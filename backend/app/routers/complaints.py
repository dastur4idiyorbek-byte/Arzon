"""Customer complaints (the super-admin side lives in super_admin.py)."""
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Order, Shikoyat, Store, User
from ..security import get_current_user
from ..services.push import push_store_admins
from ..services.super_xabar import super_adminlarga

router = APIRouter(prefix="/api/shikoyat", tags=["shikoyat"])


class ShikoyatBody(BaseModel):
    order_id: int
    matn: str = Field(min_length=3, max_length=2000)
    rasm_url: str | None = None


def complaint_out(c: Shikoyat) -> dict:
    return {"id": c.id, "order_id": c.order_id, "store_id": c.store_id, "user_id": c.user_id,
            "matn": c.matn, "rasm_url": c.rasm_url, "holat": c.holat, "admin_javobi": c.admin_javobi,
            "yaratilgan_vaqt": c.yaratilgan_vaqt.isoformat() if c.yaratilgan_vaqt else None}


@router.post("")
def create_complaint(payload: ShikoyatBody, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    order = db.get(Order, payload.order_id)
    if order is None or order.user_id != user.id:
        raise HTTPException(404, "Buyurtma topilmadi.")
    if payload.rasm_url and not payload.rasm_url.startswith("/media/db/"):
        raise HTTPException(400, "Rasm havolasi noto'g'ri.")
    complaint = Shikoyat(order_id=order.id, user_id=user.id, store_id=order.store_id,
                         matn=payload.matn.strip(), rasm_url=payload.rasm_url, holat="yangi")
    db.add(complaint)
    db.commit()
    db.refresh(complaint)
    push_store_admins(db, db.get(Store, order.store_id), "Yangi shikoyat", f"Buyurtma #{order.id} bo'yicha shikoyat keldi.",
                      {"type": "complaint", "complaint_id": complaint.id})
    store = db.get(Store, order.store_id)
    dokon = store.nomi if store else "Do'kon"
    background.add_task(super_adminlarga, "⚠️ Yangi shikoyat",
                        f"{dokon} — buyurtma #{order.id}: {complaint.matn[:120]}",
                        {"type": "super_admin", "bolim": "shikoyatlar"})
    return complaint_out(complaint)


@router.get("")
def my_complaints(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(select(Shikoyat).where(Shikoyat.user_id == user.id).order_by(Shikoyat.id.desc())).all()
    return [complaint_out(c) for c in rows]
