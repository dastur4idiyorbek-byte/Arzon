"""🎁 Sovg'a aksiyasi mantig'i.

Qanday ishlaydi:
  1. Sotuvchi `kodlar_soni` ta kod oladi va «har kod nechta xarid ichidan biriga chiqsin» (`oraliq`) ni tanlaydi.
  2. Xaridlar `oraliq` talik bloklarga bo'linadi; har blokda bitta TASODIFIY xaridga bitta kod chiqadi.
     Kodlar ham aralashtiriladi — sotuvchi ro'yxatidagi 1-kod birinchi chiqadi degani emas.
  3. Xarid to'lovi tasdiqlanganda sanaladi. Do'konning o'z adminlari xaridi sanalmaydi.
  4. Mijoz buyurtmani rad etsa — kod qaytib, qolgan xaridlar orasiga yana tasodifiy joylanadi.
  5. Aksiya davomida narx oshirilsa / chegirma olib tashlansa — ogohlantirish yoziladi va super-adminga boradi.
"""
from __future__ import annotations

import logging
import secrets

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Aksiya, AksiyaKod, Order, Store, User, _now
from .push import push_store_admins, push_user_id, send_push
from .telegram import notify_user

logger = logging.getLogger(__name__)
_tasodif = secrets.SystemRandom()


def yangi_kod(db: Session, band: set[str] | None = None) -> str:
    """Buyurtma kodlari bilan bir xil ko'rinish (6 belgi, harf+raqam) va ulardan ham farqli."""
    band = band if band is not None else set()
    for _ in range(50):
        kod = secrets.token_hex(3).upper()
        if kod in band:
            continue
        if db.scalar(select(AksiyaKod.id).where(AksiyaKod.kod == kod)) is None and \
                db.scalar(select(Order.id).where(Order.kod == kod)) is None:
            band.add(kod)
            return kod
    raise RuntimeError("Aksiya kodi yaratilmadi")


def navbatlar(kodlar_soni: int, oraliq: int) -> list[int]:
    """Har blokdan bitta tasodifiy xarid raqami (1 dan boshlab), so'ng aralashtiriladi."""
    joylar = [blok * oraliq + _tasodif.randint(1, oraliq) for blok in range(kodlar_soni)]
    _tasodif.shuffle(joylar)
    return joylar


def faol_aksiya(db: Session, store_id: int) -> Aksiya | None:
    return db.scalar(select(Aksiya).where(Aksiya.store_id == store_id, Aksiya.holat == "faol")
                     .order_by(Aksiya.id.desc()).limit(1))


def kutilayotgan_soni(db: Session, aksiya: Aksiya) -> int:
    return len(db.scalars(select(AksiyaKod.id).where(AksiyaKod.aksiya_id == aksiya.id,
                                                     AksiyaKod.holat == "kutilmoqda")).all())


def xaridni_sanash(db: Session, order: Order) -> AksiyaKod | None:
    """To'lov tasdiqlanganda chaqiriladi (commit chaqiruvchida). Kod chiqsa — o'sha kodni qaytaradi."""
    aksiya = faol_aksiya(db, order.store_id)
    if aksiya is None:
        return None
    store = db.get(Store, order.store_id)
    if store and order.user_id in (store.admin_ids or []):
        return None  # sotuvchi o'zidan xarid qilib kod ololmaydi
    if db.scalar(select(AksiyaKod.id).where(AksiyaKod.order_id == order.id)) is not None:
        return None
    aksiya.hisoblagich = (aksiya.hisoblagich or 0) + 1
    kod = db.scalar(select(AksiyaKod).where(AksiyaKod.aksiya_id == aksiya.id, AksiyaKod.holat == "kutilmoqda",
                                            AksiyaKod.navbat == aksiya.hisoblagich).limit(1))
    if kod is None:
        return None
    kod.holat = "chiqdi"
    kod.order_id = order.id
    kod.user_id = order.user_id
    kod.chiqqan_vaqt = _now()
    return kod


def sovga_xabarlari(db: Session, kod: AksiyaKod, order: Order) -> None:
    push_user_id(db, order.user_id, "🎁 Sizga sovg'a chiqdi!",
                 f"Buyurtmangizda sovg'a bor. Kod: {kod.kod} — uni do'konga ko'rsating.",
                 {"type": "order", "order_id": order.id})
    push_store_admins(db, db.get(Store, order.store_id), "🎁 Aksiya kodi chiqdi",
                      f"{kod.kod} kodi #{order.id} buyurtmaga chiqdi.", {"type": "aksiya"})


def kodni_qaytarish(db: Session, order: Order) -> None:
    """Mijoz buyurtmani rad etdi — kod qaytadi va qolgan xaridlar orasiga yana tasodifiy joylanadi."""
    kod = db.scalar(select(AksiyaKod).where(AksiyaKod.order_id == order.id, AksiyaKod.holat == "chiqdi"))
    if kod is None:
        return
    aksiya = db.get(Aksiya, kod.aksiya_id)
    kod.order_id = None
    kod.user_id = None
    kod.chiqqan_vaqt = None
    if aksiya is None or aksiya.holat != "faol":
        kod.holat = "bekor"
        return
    band = set(db.scalars(select(AksiyaKod.navbat).where(AksiyaKod.aksiya_id == aksiya.id,
                                                          AksiyaKod.holat == "kutilmoqda")).all())
    boshi = (aksiya.hisoblagich or 0) + 1
    bosh = [n for n in range(boshi, aksiya.jami_xarid + 1) if n not in band]
    if not bosh:
        aksiya.jami_xarid = max(aksiya.jami_xarid, boshi - 1) + (aksiya.oraliq or 1)
        bosh = [n for n in range(boshi, aksiya.jami_xarid + 1) if n not in band]
    kod.navbat = _tasodif.choice(bosh)
    kod.holat = "kutilmoqda"


def _super_adminlar(db: Session) -> list[User]:
    ids = settings.super_admin_telegram_id_list
    return list(db.scalars(select(User).where(User.telegram_id.in_(ids))).all()) if ids else []


def narx_ogohlantirishi(db: Session, product, sabablar: list[str]) -> str | None:
    """Aksiya davomida narx oshdi / chegirma olindi — yozib qo'yadi va matnni qaytaradi (xabar alohida)."""
    if not sabablar:
        return None
    aksiya = faol_aksiya(db, product.store_id)
    if aksiya is None:
        return None
    matn = f"«{product.nomi}»: " + "; ".join(sabablar)
    aksiya.ogohlantirishlar = list(aksiya.ogohlantirishlar or []) + [
        {"vaqt": _now().isoformat(), "product_id": product.id, "matn": matn}]
    return matn


def ogohlantirish_yuborish(store_id: int, store_nomi: str, matn: str) -> None:
    """Fon vazifasi: super-adminlarga Telegram + push. O'z sessiyasini ochadi."""
    from ..database import SessionLocal
    text = (f"⚠️ Aksiya xavfi — «{store_nomi}» (#{store_id})\n{matn}\n\n"
            "Sovg'a aksiyasi davomida narx oshirildi yoki chegirma olib tashlandi: xaridor sovg'a uchun "
            "yashirin qo'shimcha to'layotgan bo'lishi mumkin (qimor xavfi).")
    for tg in settings.super_admin_telegram_id_list:
        notify_user(tg, text)
    try:
        with SessionLocal() as db:
            for u in _super_adminlar(db):
                send_push(u.expo_push_token, "⚠️ Aksiya xavfi", f"{store_nomi}: {matn}", {"type": "aksiya_xavf"})
    except Exception as exc:  # pragma: no cover - faqat log
        logger.warning("Aksiya ogohlantirish push xatosi: %s", exc)
