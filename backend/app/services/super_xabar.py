"""Super-adminga xabar (Telegram bot + ilova push). Zanjirning uchinchi bo'g'ini jim qolmasin:
yangi sotuvchi arizasi, shikoyat — super-admin darhol bilsin. Fon vazifasi sifatida chaqiriladi."""
from __future__ import annotations
import logging

from sqlalchemy import select

from ..config import settings
from ..models import User
from .push import push_user_id
from .telegram import notify_user

logger = logging.getLogger("arzon.super_xabar")


def super_adminlarga(sarlavha: str, matn: str, data: dict | None = None) -> None:
    from ..database import SessionLocal
    ids = settings.super_admin_telegram_id_list
    for tg in ids:
        try:
            notify_user(tg, f"{sarlavha}\n{matn}")
        except Exception as exc:  # pragma: no cover
            logger.warning("Super-admin Telegram xatosi: %s", exc)
    if not ids:
        return
    try:
        with SessionLocal() as db:
            for u in db.scalars(select(User).where(User.telegram_id.in_(ids))).all():
                push_user_id(db, u.id, sarlavha, matn, data or {"type": "super_admin"})
    except Exception as exc:  # pragma: no cover
        logger.warning("Super-admin push xatosi: %s", exc)
