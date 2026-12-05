"""ARZON 2.0 applies subscription reminders exactly two days before expiry."""
from __future__ import annotations
import logging
from datetime import timedelta
from zoneinfo import ZoneInfo
from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy import select
from ..database import SessionLocal
from ..models import Order, Product, Store, User, _as_aware, _now
from .push import push_store_admins, push_user

TOLOVSIZ_MUDDAT = timedelta(hours=48)  # chek yuklanmagan buyurtma shuncha vaqtdan keyin bekor bo'ladi

logger = logging.getLogger("arzon.daily")
TZ = ZoneInfo("Asia/Bishkek")
_scheduler: BackgroundScheduler | None = None


def daily_maintenance() -> dict:
    now = _now()
    target_date = (now + timedelta(days=2)).astimezone(TZ).date()
    expired_discounts = suspended = reminders = 0
    with SessionLocal() as db:
        for product in db.scalars(select(Product).where(Product.skidka_foizi > 0, Product.skidka_muddati.is_not(None))).all():
            if _as_aware(product.skidka_muddati) < now:
                product.skidka_foizi = 0
                product.yakuniy_narx = None
                expired_discounts += 1
        for store in db.scalars(select(Store).where(Store.holat == "faol")).all():
            expiry = _as_aware(store.obuna_muddati_tugashi or store.arenda_muddati_tugashi)
            if expiry is None:
                continue
            recipients = [db.get(User, uid) for uid in (store.admin_ids or [])]
            if expiry.astimezone(TZ).date() == target_date and expiry > now:
                for recipient in recipients:
                    if recipient:
                        reminders += int(push_user(db, recipient, "Obuna tugayapti", f"{store.nomi} do'koni obunasi 2 kun ichida tugaydi.", {"type": "subscription", "store_id": store.id}))
            elif expiry <= now:
                store.holat = "vaqtincha_toxtatilgan"
                suspended += 1
                for recipient in recipients:
                    if recipient:
                        push_user(db, recipient, "Do'kon vaqtincha to'xtatildi", f"{store.nomi} do'koni obunasi tugadi.", {"type": "store_suspended", "store_id": store.id})
        db.commit()
        stale, nudged = order_chain_maintenance(db, now)
    logger.info("Daily maintenance discounts=%s suspended=%s reminders=%s stale=%s nudged=%s",
                expired_discounts, suspended, reminders, stale, nudged)
    return {"expired_discounts": expired_discounts, "suspended_stores": suspended, "reminders": reminders,
            "stale_orders": stale, "seller_reminders": nudged}


def order_chain_maintenance(db, now) -> tuple[int, int]:
    """Zanjirda osilib qolgan buyurtmalar:
    1) 48 soatda chek yuklanmagan — bekor qilinadi (xaridorga xabar);
    2) sotuvchi ko'rmagan cheklar va qabul qilinmagan to'langan buyurtmalar — sotuvchiga eslatma."""
    stale = 0
    for o in db.scalars(select(Order).where(Order.holat == "tolov_kutilmoqda", Order.tolov_holati == "kutilmoqda",
                                            Order.chek_rasm_url.is_(None))).all():
        created = _as_aware(o.yaratilgan_vaqt)
        if created is not None and now - created >= TOLOVSIZ_MUDDAT:
            o.holat = "bekor_qilindi"
            o.tolov_holati = "bekor"
            stale += 1
            push_user(db, db.get(User, o.user_id), "Buyurtma bekor qilindi",
                      f"#{o.id} buyurtma uchun 48 soat ichida to'lov cheki yuklanmadi.", {"type": "order", "order_id": o.id})
    db.commit()

    kutayotgan: dict[int, list[int]] = {}  # store_id → [cheklar, qabul qilinmaganlar]
    for o in db.scalars(select(Order).where(Order.holat.in_(("tolov_kutilmoqda", "yangi")))).all():
        if o.holat == "tolov_kutilmoqda" and o.tolov_holati == "kutilmoqda" and o.chek_rasm_url:
            kutayotgan.setdefault(o.store_id, [0, 0])[0] += 1
        elif o.holat == "yangi" and o.tolov_holati == "tasdiqlandi":
            kutayotgan.setdefault(o.store_id, [0, 0])[1] += 1
    nudged = 0
    for store_id, (cheklar, yangilar) in kutayotgan.items():
        store = db.get(Store, store_id)
        if store is None:
            continue
        qism = []
        if cheklar:
            qism.append(f"{cheklar} ta chek tekshiruvni kutyapti")
        if yangilar:
            qism.append(f"{yangilar} ta to'langan buyurtma qabul qilinmagan")
        nudged += int(push_store_admins(db, store, "⏰ Buyurtmalar kutyapti", f"{store.nomi}: " + ", ".join(qism) + ".",
                                        {"type": "store_orders", "store_id": store_id}) > 0)
    return stale, nudged


def _morning_orders() -> None:
    """Ertalabki eslatma: kechasi kelgan cheklar/buyurtmalar sotuvchidan qolib ketmasin."""
    with SessionLocal() as db:
        order_chain_maintenance(db, _now())


def start_daily_jobs() -> None:
    global _scheduler
    if _scheduler and _scheduler.running:
        return
    _scheduler = BackgroundScheduler(timezone=TZ)
    _scheduler.add_job(daily_maintenance, "cron", hour=21, minute=0, id="arzon-daily", replace_existing=True)
    _scheduler.add_job(_morning_orders, "cron", hour=10, minute=0, id="arzon-orders-morning", replace_existing=True)
    _scheduler.start()


def stop_daily_jobs() -> None:
    global _scheduler
    if _scheduler and _scheduler.running:
        _scheduler.shutdown(wait=False)
    _scheduler = None
