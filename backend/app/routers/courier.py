"""Courier APIs based on native User.is_kuryer."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Order, YetkazishHudud, User
from ..security import require_kuryer
from ..services.aksiya import kodni_qaytarish
from ..services.push import push_user

router = APIRouter(prefix="/api/courier", tags=["courier"])


@router.get("/zones")
def my_zones(db: Session = Depends(get_db), courier: User = Depends(require_kuryer)):
    return [{"id": z.id, "hudud_nomi": z.hudud_nomi, "vaqt_oraligi": z.vaqt_oraligi,
             "boshlanish_soati": z.boshlanish_soati, "narx": float(z.narx), "faol": z.faol}
            for z in db.scalars(select(YetkazishHudud).where(YetkazishHudud.faol.is_(True), YetkazishHudud.store_id.is_(None))).all()]


@router.get("/orders")
def available_orders(hudud_id: int | None = None, soat: str | None = None,
                     db: Session = Depends(get_db), courier: User = Depends(require_kuryer)):
    query = select(Order).where(
        Order.yetkazish_turi == "kuryer",
        Order.yetkazish_rejimi == "platforma",
        Order.holat.in_(["yangi", "tayyorlanmoqda", "yolda"]),
        Order.kuryer_user_id.is_(None),
        Order.tolov_holati == "tasdiqlandi",
    )
    if hudud_id is not None:
        query = query.where(Order.hudud_id == hudud_id)
    if soat:
        query = query.where(Order.boshlanish_soati == soat)
    return [{"id": o.id, "store_id": o.store_id, "user_id": o.user_id, "jami_narx": float(o.jami_narx),
             "manzil": o.manzil, "lokatsiya_lat": float(o.lokatsiya_lat) if o.lokatsiya_lat is not None else None,
             "lokatsiya_lng": float(o.lokatsiya_lng) if o.lokatsiya_lng is not None else None,
             "holat": o.holat, "oldindan_summa": float(o.oldindan_summa), "qoldiq_summa": float(o.qoldiq_summa),
             "hudud_id": o.hudud_id, "hudud_nomi": o.hudud_nomi, "boshlanish_soati": o.boshlanish_soati}
            for o in db.scalars(query.order_by(Order.boshlanish_soati, Order.id)).all()]


@router.post("/orders/{order_id}/take")
def take_order(order_id: int, db: Session = Depends(get_db), courier: User = Depends(require_kuryer)):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Buyurtma topilmadi.")
    if order.yetkazish_turi != "kuryer" or order.yetkazish_rejimi != "platforma":
        raise HTTPException(400, "Bu buyurtmani do'konning o'zi yetkazadi.")
    if order.tolov_holati != "tasdiqlandi":
        raise HTTPException(400, "Buyurtma to'lovi tasdiqlanmagan.")
    if order.holat not in ("yangi", "tayyorlanmoqda"):
        raise HTTPException(400, "Bu buyurtmani hozir qabul qilib bo'lmaydi.")
    if order.kuryer_user_id is not None:
        raise HTTPException(400, "Buyurtma boshqa kuryerga biriktirilgan.")
    order.kuryer_user_id = courier.id
    order.holat = "yolda"
    db.commit()
    customer = db.get(User, order.user_id)
    push_user(db, customer, "Buyurtma yo'lda", "Kuryer buyurtmangizni qabul qildi.", {"type": "order", "order_id": order.id})
    return {"id": order.id, "holat": order.holat}


@router.post("/orders/{order_id}/delivered")
def delivered(order_id: int, db: Session = Depends(get_db), courier: User = Depends(require_kuryer)):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Buyurtma topilmadi.")
    if order.kuryer_user_id != courier.id:
        raise HTTPException(403, "Bu buyurtma sizga biriktirilmagan.")
    if order.holat != "yolda":
        raise HTTPException(400, "Buyurtma yo'lda holatida emas.")
    order.holat = "topshirildi"
    from datetime import datetime, timezone
    order.tasdiqlangan_vaqt = datetime.now(timezone.utc)
    db.commit()
    push_user(db, db.get(User, order.user_id), "Buyurtma topshirildi", "Buyurtmangiz topshirildi. Xaridingiz uchun rahmat!", {"type": "order", "order_id": order.id})
    return {"id": order.id, "holat": order.holat}


@router.post("/orders/{order_id}/mijoz-rad-etdi")
def customer_rejected(order_id: int, db: Session = Depends(get_db), courier: User = Depends(require_kuryer)):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Buyurtma topilmadi.")
    if order.kuryer_user_id != courier.id:
        raise HTTPException(403, "Bu buyurtma sizga biriktirilmagan.")
    if order.holat != "yolda":
        raise HTTPException(400, "Faqat yo'lda holatidagi buyurtmani rad etish mumkin.")
    from decimal import Decimal
    delivery = Decimal(str(order.yetkazish_narxi or 0))
    refund = (Decimal(str(order.oldindan_summa or 0)) - delivery).quantize(Decimal("0.01"))
    order.qaytarilgan_summa = float(max(refund, Decimal("0")))
    order.holat = "mijoz_rad_etdi"
    kodni_qaytarish(db, order)  # 🎁 sovg'a kodi boshqa xaridorga qaytadan tasodifiy chiqadi
    db.commit()
    push_user(db, db.get(User, order.user_id), "Buyurtma rad etildi", f"Qaytariladigan summa: {order.qaytarilgan_summa}", {"type": "order", "order_id": order.id})
    return {"id": order.id, "qaytarilgan_summa": float(order.qaytarilgan_summa), "holat": order.holat}
