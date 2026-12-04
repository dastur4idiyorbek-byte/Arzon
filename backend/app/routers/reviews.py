"""Tovar haqida fikrlar va yulduzcha baho.

Ko'rish — hamma uchun (mehmon ham). Fikr qoldirish — faqat ro'yxatdan o'tganlar; bitta tovarga bitta fikr
(qayta yozilsa yangilanadi). Sotuvchi o'z do'koni tovariga baho qo'ya olmaydi.
Tovarni haqiqatan sotib olgan bo'lsa (buyurtma topshirilgan) fikr yonida «Xarid qilgan» belgisi chiqadi.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Order, Product, Sharh, Store, User, _as_aware, _now
from ..security import get_current_user, get_optional_user

router = APIRouter(prefix="/api", tags=["reviews"])


class SharhBody(BaseModel):
    baho: int = Field(ge=1, le=5)
    matn: str | None = Field(default=None, max_length=1000)


def _korinadigan_ism(user: User | None) -> str:
    """«Ali Valiyev» → «Ali V.» — to'liq familiya ko'rsatilmaydi."""
    sozlar = ((user.ism if user else None) or "").split()
    if not sozlar:
        return "Xaridor"
    return sozlar[0] if len(sozlar) == 1 else f"{sozlar[0]} {sozlar[1][0].upper()}."


def _xaridorlar(db: Session, product_id: int) -> set[int]:
    """Bu tovar bo'yicha buyurtmasi topshirilgan foydalanuvchilar."""
    ids: set[int] = set()
    for user_id, items in db.execute(select(Order.user_id, Order.mahsulotlar).where(Order.holat == "topshirildi")).all():
        if any(isinstance(i, dict) and i.get("product_id") == product_id for i in items or []):
            ids.add(user_id)
    return ids


@router.get("/products/{product_id}/sharhlar")
def list_reviews(product_id: int, db: Session = Depends(get_db), user: User | None = Depends(get_optional_user)):
    if db.get(Product, product_id) is None:
        raise HTTPException(404, "Tovar topilmadi.")
    rows = db.scalars(select(Sharh).where(Sharh.product_id == product_id).order_by(Sharh.yaratilgan_vaqt.desc())).all()
    xaridorlar = _xaridorlar(db, product_id)
    taqsimot = {str(b): 0 for b in range(1, 6)}
    sharhlar, mening = [], None
    for r in rows:
        taqsimot[str(r.baho)] += 1
        item = {"id": r.id, "ism": _korinadigan_ism(db.get(User, r.user_id)), "baho": r.baho, "matn": r.matn,
                "sana": _as_aware(r.yaratilgan_vaqt).isoformat(), "xarid_qilgan": r.user_id in xaridorlar,
                "meniki": bool(user and r.user_id == user.id)}
        if item["meniki"]:
            mening = item
        sharhlar.append(item)
    soni = len(rows)
    return {
        "ortacha": round(sum(r.baho for r in rows) / soni, 1) if soni else None,
        "soni": soni, "taqsimot": taqsimot, "sharhlar": sharhlar, "mening": mening,
        "xarid_qilganman": bool(user and user.id in xaridorlar),
    }


@router.post("/products/{product_id}/sharhlar")
def save_review(product_id: int, body: SharhBody, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(404, "Tovar topilmadi.")
    store = db.get(Store, product.store_id)
    if store and user.id in (store.admin_ids or []):
        raise HTTPException(403, "O'z do'koningiz tovariga baho qo'ya olmaysiz.")
    matn = (body.matn or "").strip() or None
    sharh = db.scalar(select(Sharh).where(Sharh.product_id == product_id, Sharh.user_id == user.id))
    if sharh is None:
        sharh = Sharh(product_id=product_id, user_id=user.id, baho=body.baho, matn=matn)
        db.add(sharh)
    else:
        sharh.baho, sharh.matn, sharh.yaratilgan_vaqt = body.baho, matn, _now()
    db.commit()
    return {"id": sharh.id, "ok": True}


@router.delete("/products/{product_id}/sharhlar")
def delete_review(product_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    sharh = db.scalar(select(Sharh).where(Sharh.product_id == product_id, Sharh.user_id == user.id))
    if sharh is None:
        raise HTTPException(404, "Fikr topilmadi.")
    db.delete(sharh)
    db.commit()
    return {"ochirildi": True}
