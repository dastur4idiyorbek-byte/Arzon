"""Native Expo push notifications."""
import logging
import httpx
from sqlalchemy.orm import Session
from ..models import User

logger = logging.getLogger("arzon.push")
EXPO_URL = "https://exp.host/--/api/v2/push/send"


def _valid(token):
    return bool(token) and (token.startswith("ExponentPushToken[") or token.startswith("ExpoPushToken["))


def send_push(token: str | None, title: str, body: str, data: dict | None = None) -> bool:
    if not _valid(token):
        return False
    message = {"to": token, "title": title, "body": body, "sound": "default", "priority": "high"}
    if data:
        message["data"] = data
    try:
        response = httpx.post(EXPO_URL, json=message, headers={"Content-Type": "application/json", "Accept": "application/json"}, timeout=8)
        return response.status_code == 200
    except Exception as exc:
        logger.warning("Expo push failed: %s", exc)
        return False


def send_push_many(tokens: list[str], title: str, body: str, data: dict | None = None) -> int:
    """Ko'p foydalanuvchiga: Expo bir so'rovda 100 tagacha xabar qabul qiladi."""
    valid = [t for t in dict.fromkeys(tokens) if _valid(t)]
    sent = 0
    for i in range(0, len(valid), 100):
        batch = [{"to": t, "title": title, "body": body, "sound": "default", **({"data": data} if data else {})}
                 for t in valid[i:i + 100]]
        try:
            r = httpx.post(EXPO_URL, json=batch, headers={"Content-Type": "application/json", "Accept": "application/json"}, timeout=15)
            if r.status_code == 200:
                sent += len(batch)
        except Exception as exc:
            logger.warning("Expo batch push failed: %s", exc)
    return sent


def push_user(db: Session, user: User | None, title: str, body: str, data: dict | None = None) -> bool:
    return push_user_id(db, user.id, title, body, data) if user else False


def push_user_id(db: Session, user_id: int | None, title: str, body: str, data: dict | None = None) -> bool:
    if not user_id:
        return False
    user = db.get(User, user_id)
    return send_push(user.expo_push_token, title, body, data) if user else False


def push_admin_ids(db: Session, admin_ids, title: str, body: str, data: dict | None = None) -> int:
    return sum(push_user_id(db, uid, title, body, data) for uid in (admin_ids or []))


def push_store_admins(db: Session, store, title: str, body: str, data: dict | None = None) -> int:
    return push_admin_ids(db, store.admin_ids, title, body, data) if store else 0
