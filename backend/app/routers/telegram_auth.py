"""Login through the ARZON Telegram bot (start -> bot confirms -> app polls)."""
import hmac
import logging

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import TelegramLogin, User
from ..security import RateLimiter
from ..services import telegram
from .auth import _response

router = APIRouter(tags=["telegram"])
logger = logging.getLogger("arzon.telegram")
_limiter = RateLimiter(20, 60)


class PollBody(BaseModel):
    token: str


@router.post("/api/auth/telegram/start")
def telegram_start(request: Request, db: Session = Depends(get_db)):
    if not settings.telegram_bot_username:
        raise HTTPException(503, "Telegram orqali kirish hozircha sozlanmagan.")
    if not _limiter.check(request.client.host if request.client else "unknown"):
        raise HTTPException(429, "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring.")
    login = telegram.new_login(db)
    return {
        "token": login.token,
        "bot_url": f"https://t.me/{settings.telegram_bot_username.lstrip('@')}?start={login.token}",
        "muddat_soniya": int(telegram.LOGIN_TTL.total_seconds()),
    }


@router.post("/api/auth/telegram/poll")
def telegram_poll(payload: PollBody, db: Session = Depends(get_db)):
    login = db.scalar(select(TelegramLogin).where(TelegramLogin.token == payload.token))
    if login is None or login.holat == "ishlatildi" or telegram.is_expired(login):
        raise HTTPException(410, "Kirish havolasi eskirgan. Qaytadan urinib ko'ring.")
    if login.holat != "tasdiqlandi":
        return {"holat": "kutilmoqda"}
    user = db.scalar(select(User).where(User.telegram_id == login.telegram_id))
    if user is None:
        user = User(telegram_id=login.telegram_id, telegram_username=login.username, ism=login.ism)
        db.add(user)
        db.flush()
    else:
        user.telegram_username = login.username or user.telegram_username
        user.ism = user.ism or login.ism
    if login.telegram_id in settings.kuryer_telegram_id_list:
        user.is_kuryer = True
    login.holat = "ishlatildi"
    db.commit()
    db.refresh(user)
    return {"holat": "tasdiqlandi", **_response(db, user)}


@router.post("/api/telegram/webhook")
def telegram_webhook(
    update: dict = Body(...),
    secret: str = Header(default="", alias="X-Telegram-Bot-Api-Secret-Token"),
    db: Session = Depends(get_db),
):
    expected = settings.telegram_webhook_secret
    if not expected or not hmac.compare_digest(secret.encode(), expected.encode()):
        raise HTTPException(403, "Ruxsat yo'q.")
    try:
        telegram.handle_update(db, update)
    except Exception:  # Telegram retries on errors; never let it loop
        logger.exception("Telegram update failed")
    return {"ok": True}
