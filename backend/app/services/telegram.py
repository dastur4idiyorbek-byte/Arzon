"""Telegram bot login. The bot only confirms who the person is; Telegram itself vouches for the ID."""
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


def _api(method: str, payload: dict) -> bool:
    if not settings.telegram_bot_token:
        return False
    try:
        r = httpx.post(f"https://api.telegram.org/bot{settings.telegram_bot_token}/{method}", json=payload, timeout=8)
        return r.status_code == 200
    except Exception as exc:  # never log the URL: it contains the bot token
        logger.warning("Telegram %s failed: %s", method, type(exc).__name__)
        return False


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
    return _as_aware(login.yaratilgan_vaqt) + LOGIN_TTL < _now()


def new_login(db: Session) -> TelegramLogin:
    db.execute(delete(TelegramLogin).where(TelegramLogin.yaratilgan_vaqt < _now() - timedelta(hours=1)))
    login = TelegramLogin(token=secrets.token_urlsafe(24))
    db.add(login)
    db.commit()
    db.refresh(login)
    return login


def _find_pending(db: Session, token: str) -> TelegramLogin | None:
    login = db.scalar(select(TelegramLogin).where(TelegramLogin.token == token)) if token else None
    if login is None or login.holat != "kutilmoqda" or is_expired(login):
        return None
    return login


def handle_update(db: Session, update: dict) -> None:
    message = update.get("message")
    if message and (message.get("chat") or {}).get("type") == "private":
        chat_id = message["chat"]["id"]
        text = (message.get("text") or "").strip()
        if not text.startswith("/start"):
            return
        parts = text.split(maxsplit=1)
        token = parts[1].strip() if len(parts) > 1 else ""
        if not token:
            _api("sendMessage", {"chat_id": chat_id, "text": "Salom! ARZON ilovasida «Telegram orqali kirish» tugmasini bosing."})
            return
        login = _find_pending(db, token)
        if login is None:
            _api("sendMessage", {"chat_id": chat_id, "text": "Havola eskirgan. Ilovadan qaytadan urinib ko'ring."})
            return
        _api("sendMessage", {
            "chat_id": chat_id,
            "text": "ARZON ilovasiga kirishni tasdiqlaysizmi?\n\nAgar buni siz so'ramagan bo'lsangiz, tugmani bosmang.",
            "reply_markup": {"inline_keyboard": [[{"text": "✅ Ha, tasdiqlayman", "callback_data": f"ok:{login.token}"}]]},
        })
        return

    query = update.get("callback_query")
    if query and (query.get("data") or "").startswith("ok:"):
        sender = query.get("from") or {}
        login = _find_pending(db, query["data"][3:])
        if login is None or not sender.get("id"):
            _api("answerCallbackQuery", {"callback_query_id": query.get("id"), "text": "Havola eskirgan."})
            return
        login.telegram_id = int(sender["id"])
        login.ism = " ".join(x for x in (sender.get("first_name"), sender.get("last_name")) if x) or None
        login.username = sender.get("username")
        login.holat = "tasdiqlandi"
        db.commit()
        _api("answerCallbackQuery", {"callback_query_id": query.get("id"), "text": "Tasdiqlandi"})
        _api("sendMessage", {"chat_id": sender["id"], "text": "✅ Tasdiqlandi. ARZON ilovasiga qayting."})
