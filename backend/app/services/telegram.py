"""Telegram bot login.

Oqim: ilova /api/auth/telegram/start dan havola oladi -> foydalanuvchi botda /start <token> ->
bot «📱 Raqamni ulashish» tugmasini yuboradi -> foydalanuvchi O'Z kontaktini ulashadi ->
kirish tasdiqlanadi. Telegram ID'ni ham, telefon raqamini ham Telegram o'zi kafolatlaydi
(kontakt.user_id == yuboruvchi ID bo'lsagina qabul qilinadi) — SMS yoki WhatsApp kerak emas, bepul.
"""
from __future__ import annotations

import logging
import secrets
from datetime import timedelta

import httpx
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import TelegramLogin, _as_aware, _now

logger = logging.getLogger("arzon.telegram")
LOGIN_TTL = timedelta(minutes=5)
# Tasdiqlangan kirishni ilova shuncha vaqtgacha olib keta oladi (foydalanuvchi Telegram'da kechiksa ham).
NATIJA_TTL = timedelta(minutes=20)


def _api(method: str, payload: dict) -> bool:
    if not settings.telegram_bot_token:
        return False
    try:
        r = httpx.post(f"https://api.telegram.org/bot{settings.telegram_bot_token}/{method}", json=payload, timeout=8)
        return r.status_code == 200
    except Exception as exc:  # never log the URL: it contains the bot token
        logger.warning("Telegram %s failed: %s", method, type(exc).__name__)
        return False


def notify_user(telegram_id: int | None, text: str) -> bool:
    """Foydalanuvchiga bot orqali xabar (masalan sotuvchi arizasi tasdiqlanganda). Token bo'lmasa jim o'tadi."""
    if not telegram_id:
        return False
    return _api("sendMessage", {"chat_id": telegram_id, "text": text})


def ensure_webhook() -> bool:
    """Registers the webhook on startup when the environment is fully configured."""
    if not (settings.telegram_bot_token and settings.public_base_url and settings.telegram_webhook_secret):
        return False
    return _api("setWebhook", {
        "url": settings.public_base_url.rstrip("/") + "/api/telegram/webhook",
        "secret_token": settings.telegram_webhook_secret,
        "allowed_updates": ["message", "callback_query"],
    })


def is_expired(login: TelegramLogin) -> bool:
    """Kutilayotgan kirish 5 daqiqada eskiradi; tasdiqlangani — 20 daqiqada (ilova olib ketishi uchun)."""
    ttl = LOGIN_TTL if login.holat == "kutilmoqda" else NATIJA_TTL
    return _as_aware(login.yaratilgan_vaqt) + ttl < _now()


def new_login(db: Session, user_id: int | None = None) -> TelegramLogin:
    db.execute(delete(TelegramLogin).where(TelegramLogin.yaratilgan_vaqt < _now() - timedelta(hours=1)))
    login = TelegramLogin(token=secrets.token_urlsafe(24), user_id=user_id)
    db.add(login)
    db.commit()
    db.refresh(login)
    return login


def _find_pending(db: Session, token: str) -> TelegramLogin | None:
    login = db.scalar(select(TelegramLogin).where(TelegramLogin.token == token)) if token else None
    if login is None or login.holat != "kutilmoqda" or is_expired(login):
        return None
    return login


def _pending_for(db: Session, telegram_id: int) -> list[TelegramLogin]:
    """Shu Telegram foydalanuvchisi /start bosgan, hali tasdiqlanmagan kirishlar.
    Bir nechta qurilmadan bir vaqtda kirilayotgan bo'lsa — bitta raqam ulashish hammasini tasdiqlaydi."""
    logins = db.scalars(select(TelegramLogin).where(
        TelegramLogin.telegram_id == telegram_id, TelegramLogin.holat == "kutilmoqda",
    ).order_by(TelegramLogin.id.desc())).all()
    return [x for x in logins if not is_expired(x)]


def normalize_phone(raw: str) -> str:
    digits = "".join(ch for ch in raw if ch.isdigit())
    return "+" + digits if digits else ""


CONTACT_KEYBOARD = {
    "keyboard": [[{"text": "📱 Raqamni ulashish", "request_contact": True}]],
    "resize_keyboard": True, "one_time_keyboard": True,
}
REMOVE_KEYBOARD = {"remove_keyboard": True}


def handle_update(db: Session, update: dict) -> None:
    message = update.get("message")
    if not message or (message.get("chat") or {}).get("type") != "private":
        return
    chat_id = message["chat"]["id"]
    sender = message.get("from") or {}

    contact = message.get("contact")
    if contact:
        # Faqat O'Z raqamini ulashgan bo'lsa qabul qilamiz (boshqa odamning kontaktini emas).
        if not sender.get("id") or contact.get("user_id") != sender["id"]:
            _api("sendMessage", {"chat_id": chat_id, "text": "Iltimos, pastdagi tugma orqali o'zingizning raqamingizni ulashing.",
                                 "reply_markup": CONTACT_KEYBOARD})
            return
        logins = _pending_for(db, int(sender["id"]))
        if not logins:
            _api("sendMessage", {"chat_id": chat_id, "text": "Havola eskirgan. Ilovadan qaytadan urinib ko'ring.",
                                 "reply_markup": REMOVE_KEYBOARD})
            return
        for login in logins:
            login.ism = " ".join(x for x in (sender.get("first_name"), sender.get("last_name")) if x) or None
            login.username = sender.get("username")
            login.tel = normalize_phone(contact.get("phone_number") or "") or None
            login.holat = "tasdiqlandi"
        db.commit()
        qurilma = f" ({len(logins)} ta qurilma)" if len(logins) > 1 else ""
        _api("sendMessage", {"chat_id": chat_id, "text": f"✅ Tasdiqlandi{qurilma}. ARZON ilovasiga qayting.\n\n"
                             "Bitta Telegram bilan bir nechta telefon yoki planshetda kirishingiz mumkin.",
                             "reply_markup": REMOVE_KEYBOARD})
        return

    text = (message.get("text") or "").strip()
    if not text.startswith("/start"):
        return
    parts = text.split(maxsplit=1)
    token = parts[1].strip() if len(parts) > 1 else ""
    if not token:
        _api("sendMessage", {"chat_id": chat_id, "text": "Salom! ARZON ilovasida «Telegram orqali kirish» tugmasini bosing."})
        return
    login = _find_pending(db, token)
    if login is None or not sender.get("id"):
        _api("sendMessage", {"chat_id": chat_id, "text": "Havola eskirgan. Ilovadan qaytadan urinib ko'ring."})
        return
    # Kim /start bosganini eslab qolamiz; tasdiq esa faqat kontakt ulashilganda bo'ladi.
    login.telegram_id = int(sender["id"])
    db.commit()
    matn = ("ARZON hisobingizga Telegramni ulash uchun" if login.user_id else "ARZON ilovasiga kirish uchun")
    _api("sendMessage", {
        "chat_id": chat_id,
        "text": f"{matn} pastdagi «📱 Raqamni ulashish» tugmasini bosing.\n\n"
                "Agar buni siz so'ramagan bo'lsangiz, hech narsa bosmang.",
        "reply_markup": CONTACT_KEYBOARD,
    })
