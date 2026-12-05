"""Native Expo push notifications."""
import logging
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..models import PushToken, User, _now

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


def user_tokens(db: Session, user_id: int) -> list[str]:
    """Hisobning barcha qurilmalari tokenlari (bitta Telegram/hisob bir nechta qurilmada)."""
    tokens = list(db.scalars(select(PushToken.token).where(PushToken.user_id == user_id)).all())
    eski = db.scalar(select(User.expo_push_token).where(User.id == user_id))  # eski ilova versiyalari
    if eski and eski not in tokens:
        tokens.append(eski)
    return [t for t in tokens if _valid(t)]


def all_tokens(db: Session, exclude_user_ids=()) -> list[str]:
    """Hamma foydalanuvchilarning barcha qurilmalari (e'lon, qaynoq chegirma xabari)."""
    exclude = set(exclude_user_ids or ())
    seen: dict[str, None] = {}
    for uid, token in db.execute(select(PushToken.user_id, PushToken.token)).all():
        if uid not in exclude:
            seen[token] = None
    for uid, token in db.execute(select(User.id, User.expo_push_token).where(User.expo_push_token.is_not(None))).all():
        if uid not in exclude:
            seen[token] = None
    return [t for t in seen if _valid(t)]


def save_token(db: Session, user: User, token: str) -> None:
    """Qurilma tokenini hisobga yozadi. Qurilma boshqa hisobga o'tgan bo'lsa — token o'sha yangi hisobga ko'chadi."""
    row = db.scalar(select(PushToken).where(PushToken.token == token))
    if row is None:
        db.add(PushToken(user_id=user.id, token=token))
    else:
        row.user_id, row.yangilangan = user.id, _now()
    for other in db.scalars(select(User).where(User.expo_push_token == token, User.id != user.id)).all():
        other.expo_push_token = None
    user.expo_push_token = token


def remove_token(db: Session, user: User, token: str | None) -> None:
    """Faqat SHU qurilmadan chiqish — boshqa qurilmalarga bildirishnoma kelaveradi."""
    if token:
        row = db.scalar(select(PushToken).where(PushToken.token == token, PushToken.user_id == user.id))
        if row is not None:
            db.delete(row)
    if user.expo_push_token == token or token is None:
        user.expo_push_token = db.scalar(select(PushToken.token).where(PushToken.user_id == user.id,
                                                                      PushToken.token != (token or ""))
                                         .order_by(PushToken.yangilangan.desc()).limit(1))


def push_user_id(db: Session, user_id: int | None, title: str, body: str, data: dict | None = None) -> bool:
    if not user_id:
        return False
    tokens = user_tokens(db, user_id)
    if len(tokens) <= 1:
        return send_push(tokens[0], title, body, data) if tokens else False
    return send_push_many(tokens, title, body, data) > 0


def push_admin_ids(db: Session, admin_ids, title: str, body: str, data: dict | None = None) -> int:
    return sum(push_user_id(db, uid, title, body, data) for uid in (admin_ids or []))


def push_store_admins(db: Session, store, title: str, body: str, data: dict | None = None) -> int:
    return push_admin_ids(db, store.admin_ids, title, body, data) if store else 0
