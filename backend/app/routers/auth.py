"""Native authentication endpoints for Email, Google and Apple."""
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from sqlalchemy import select

from ..models import Store, User, _as_aware
from ..services import auth as auth_service
from ..services.push import remove_token, save_token, user_tokens

router = APIRouter(prefix="/api/auth", tags=["auth"])


def get_native_user(authorization: str = Header(default=""), db: Session = Depends(get_db)) -> User:
    token = authorization[7:].strip() if authorization.lower().startswith("bearer ") else ""
    uid = auth_service.decode_token(token) if token else None
    user = db.get(User, uid) if uid is not None else None
    if user is None:
        raise HTTPException(401, "Kirish talab qilinadi.")
    return user


def _obunalar(db: Session, user: User) -> list[dict]:
    """Foydalanuvchi boshqaradigan do'konlarning obunasi (profilda kunlik teskari sanoq uchun)."""
    result = []
    for s in db.scalars(select(Store).order_by(Store.id)).all():
        if user.id not in (s.admin_ids or []):
            continue
        tugash = s.obuna_muddati_tugashi or s.arenda_muddati_tugashi
        result.append({"store_id": s.id, "dokon_nomi": s.nomi, "turi": s.turi, "tarif_turi": s.tarif_turi, "holat": s.holat,
                       "tugash": _as_aware(tugash).isoformat() if tugash else None})
    return result


def _response(db: Session, user: User) -> dict:
    return {"token": auth_service.make_token(user.id), "user": {
        "id": user.id, "arzon_id": user.id, "ism": user.ism, "email": user.email,
        "tel": user.tel, "tel_tasdiqlangan": bool(user.tel_tasdiqlangan), "is_kuryer": user.is_kuryer,
        "google_ulangan": bool(user.google_sub), "apple_ulangan": bool(user.apple_sub),
        "rasm_url": user.rasm_url, "obunalar": _obunalar(db, user),
        "instagram_id": user.instagram_id, "expo_push_token": user.expo_push_token,
        "telegram_id": user.telegram_id, "telegram_username": user.telegram_username,
    }, "roles": auth_service.roles(db, user)}


class RegisterBody(BaseModel):
    email: str
    parol: str = Field(min_length=6, max_length=128)
    ism: str | None = Field(default=None, max_length=255)


class LoginBody(BaseModel):
    email: str
    parol: str


class GoogleBody(BaseModel):
    id_token: str


class AppleBody(BaseModel):
    identity_token: str
    ism: str | None = None


class ForgotBody(BaseModel):
    email: str


class ResetBody(BaseModel):
    token: str
    yangi_parol: str = Field(min_length=6, max_length=128)


class ProfileUpdate(BaseModel):
    ism: str | None = Field(default=None, max_length=255)
    tel: str | None = Field(default=None, max_length=32)
    rasm_url: str | None = Field(default=None, max_length=512)
    expo_push_token: str | None = Field(default=None, max_length=255)


@router.post("/register")
def register(payload: RegisterBody, db: Session = Depends(get_db)):
    if auth_service.get_by_email(db, payload.email):
        raise HTTPException(409, "Bu email allaqachon ro'yxatdan o'tgan.")
    return _response(db, auth_service.register_email(db, payload.email, payload.parol, payload.ism))


@router.post("/login")
def login(payload: LoginBody, db: Session = Depends(get_db)):
    user = auth_service.get_by_email(db, payload.email)
    if user is None or not auth_service.verify_password(payload.parol, user.parol_hash):
        raise HTTPException(401, "Email yoki parol noto'g'ri.")
    return _response(db, user)


@router.post("/google")
def google(payload: GoogleBody, db: Session = Depends(get_db)):
    info = auth_service.verify_google(payload.id_token)
    if info is None:
        raise HTTPException(401, "Google tokeni tekshirilmadi.")
    return _response(db, auth_service.oauth_get_or_create(db, "google", info["sub"], info.get("email"), info.get("ism")))


@router.post("/apple")
def apple(payload: AppleBody, db: Session = Depends(get_db)):
    info = auth_service.verify_apple(payload.identity_token)
    if info is None:
        raise HTTPException(401, "Apple tokeni tekshirilmadi.")
    return _response(db, auth_service.oauth_get_or_create(db, "apple", info["sub"], info.get("email"), payload.ism))


@router.post("/forgot")
def forgot(payload: ForgotBody, db: Session = Depends(get_db)):
    user = auth_service.get_by_email(db, payload.email)
    if user is None or not user.parol_hash:
        return {"ok": True}
    token = auth_service.make_reset_token(db, user)
    # No e-mail sender is wired yet: the token must never be returned to the caller
    # (anyone knowing an e-mail could take over the account). Dev-only escape hatch.
    if settings.debug_return_reset_token:
        return {"ok": True, "reset_token": token}
    return {"ok": True}


@router.post("/reset")
def reset(payload: ResetBody, db: Session = Depends(get_db)):
    if not auth_service.reset_password(db, payload.token, payload.yangi_parol):
        raise HTTPException(400, "Token noto'g'ri yoki muddati o'tgan.")
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(get_native_user), db: Session = Depends(get_db)):
    return _response(db, user)


class PushBody(BaseModel):
    token: str = Field(min_length=10, max_length=255)


@router.post("/push")
def push_register(payload: PushBody, user: User = Depends(get_native_user), db: Session = Depends(get_db)):
    """Qurilmani bildirishnomalar uchun ro'yxatga olish (hisobning boshqa qurilmalari saqlanib qoladi)."""
    save_token(db, user, payload.token.strip())
    db.commit()
    return {"ok": True, "qurilmalar": len(user_tokens(db, user.id))}


@router.delete("/push")
def push_unregister(payload: PushBody, user: User = Depends(get_native_user), db: Session = Depends(get_db)):
    """Shu qurilmadan chiqish: faqat shu qurilma tokeni o'chadi."""
    remove_token(db, user, payload.token.strip())
    db.commit()
    return {"ok": True}


@router.patch("/me")
def patch_me(payload: ProfileUpdate, user: User = Depends(get_native_user), db: Session = Depends(get_db)):
    updates = payload.model_dump(exclude_unset=True)
    if "expo_push_token" in updates:  # eski ilova versiyalari tokenni shu yerdan yuboradi
        token = (updates.pop("expo_push_token") or "").strip()
        if token:
            save_token(db, user, token)
        else:
            remove_token(db, user, user.expo_push_token)
    if "tel" in updates and (updates["tel"] or "").strip() != (user.tel or ""):
        user.tel_tasdiqlangan = False  # qo'lda kiritilgan raqam tasdiqlanmagan hisoblanadi
    for field, value in updates.items():
        setattr(user, field, value)
    db.commit(); db.refresh(user)
    return _response(db, user)
