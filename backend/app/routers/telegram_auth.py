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
from ..security import RateLimiter, get_current_user
from ..services import telegram
from .auth import _response

router = APIRouter(tags=["telegram"])
logger = logging.getLogger("arzon.telegram")
_limiter = RateLimiter(20, 60)


class PollBody(BaseModel):
    token: str


def _start(request: Request, db: Session, user_id: int | None) -> dict:
    if not settings.telegram_bot_username:
        raise HTTPException(503, "Telegram orqali kirish hozircha sozlanmagan.")
    if not _limiter.check(request.client.host if request.client else "unknown"):
        raise HTTPException(429, "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring.")
    login = telegram.new_login(db, user_id=user_id)
    return {
        "token": login.token,
        "bot_url": f"https://t.me/{settings.telegram_bot_username.lstrip('@')}?start={login.token}",
        "muddat_soniya": int(telegram.LOGIN_TTL.total_seconds()),
    }


@router.post("/api/auth/telegram/start")
def telegram_start(request: Request, db: Session = Depends(get_db)):
    return _start(request, db, None)


@router.post("/api/auth/telegram/link/start")
def telegram_link_start(request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Email/Google bilan kirgan hisobga Telegramni ulash (sotuvchi bo'lish uchun shart)."""
    if user.telegram_id:
        raise HTTPException(409, "Telegram allaqachon ulangan.")
    return _start(request, db, user.id)


def _apply_phone(user: User, login: TelegramLogin) -> None:
    if login.tel:
        user.tel = login.tel
        user.tel_tasdiqlangan = True


@router.post("/api/auth/telegram/poll")
def telegram_poll(payload: PollBody, db: Session = Depends(get_db)):
    login = db.scalar(select(TelegramLogin).where(TelegramLogin.token == payload.token))
    if login is None or telegram.is_expired(login):
        raise HTTPException(410, "Kirish havolasi eskirgan. Qaytadan urinib ko'ring.")
    if login.holat == "ishlatildi":
        # Ilova birinchi javobni olmay qolgan (orqa fonda so'rov uzilgan) — o'sha natijani qayta beramiz.
        # Token faqat shu qurilmada bor va qisqa muddatli, shuning uchun bu xavfsiz.
        egasi = db.get(User, login.natija_user_id) if login.natija_user_id else None
        if egasi is None:
            raise HTTPException(410, "Kirish havolasi eskirgan. Qaytadan urinib ko'ring.")
        return {"holat": login.natija or "tasdiqlandi", **_response(db, egasi)}
    if login.holat != "tasdiqlandi":
        return {"holat": "kutilmoqda"}
    owner = db.scalar(select(User).where(User.telegram_id == login.telegram_id))
    if login.user_id is not None:  # mavjud hisobga ulash
        user = db.get(User, login.user_id)
        if user is None:
            raise HTTPException(410, "Hisob topilmadi.")
        if owner is not None and owner.id != user.id:
            # Bu Telegram boshqa qurilmada ochilgan boshqa hisobga ulangan. Egasi Telegram orqali tasdiqladi —
            # xohlasa shu qurilmada ham o'sha hisobga o'tadi (bitta Telegram — bir nechta qurilma).
            login.holat, login.natija, login.natija_user_id = "ishlatildi", "boshqa_hisob", owner.id
            db.commit()
            return {"holat": "boshqa_hisob", **_response(db, owner)}
        user.telegram_id = login.telegram_id
        user.telegram_username = login.username or user.telegram_username
        user.ism = user.ism or login.ism
    elif owner is None:
        user = User(telegram_id=login.telegram_id, telegram_username=login.username, ism=login.ism)
        db.add(user)
        db.flush()
    else:
        user = owner
        user.telegram_username = login.username or user.telegram_username
        user.ism = user.ism or login.ism
    _apply_phone(user, login)
    if login.telegram_id in settings.kuryer_telegram_id_list:
        user.is_kuryer = True
    login.holat, login.natija, login.natija_user_id = "ishlatildi", "tasdiqlandi", user.id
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
