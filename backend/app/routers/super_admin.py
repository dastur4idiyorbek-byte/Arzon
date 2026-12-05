"""Unified super-admin router."""
from datetime import timedelta
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from .. import ai
from ..database import SessionLocal, get_db
from ..models import (SotuvchiSorovi, ObunaTarif, Store, User, PlatformaTolovUsuli,
                      YetkazishHudud, PlatformaSozlama, Order, Product, Media, Shikoyat, _as_aware, _now)
from ..security import get_current_user, require_super_admin
from ..services.push import all_tokens, push_user, send_push_many
from ..services.telegram import notify_user as tg_notify
from ..services.super_xabar import super_adminlarga
from .complaints import complaint_out

router = APIRouter(prefix="/api/super-admin", tags=["super-admin"])


TARIF_TURLARI = ("lite", "pro", "kafe")


def _tarif_turi(value: str | None) -> str | None:
    """«Pro», « PRO » → «pro». Ilova tarifni turi bo'yicha ajratadi, katta-kichik harf farq qilmasin."""
    if value is None:
        return None
    value = value.strip().lower()
    if value not in TARIF_TURLARI:
        raise ValueError("turi lite, pro yoki kafe bo'lishi kerak")
    return value


class TarifBody(BaseModel):
    turi: str
    nomi: str
    mahsulot_limiti: int | None = None
    oylik_narx: float = 0
    faol: bool = True
    tavsif: str | None = Field(default=None, max_length=1000)

    _turi = field_validator("turi")(_tarif_turi)


class SellerRequestBody(BaseModel):
    sorov_turi: str = "yangi"
    tarif_id: int | None = None
    tarif_turi: str = "lite"
    dokon_turi: str = "magazin"
    fish: str
    # Lite uchun ixtiyoriy: tel bo'lmasa Telegram tasdiqlagan raqam, dokon_nomi bo'lmasa F.I.Sh. olinadi.
    tel: str | None = None
    dokon_nomi: str | None = None
    email: str | None = Field(default=None, max_length=255)
    boshqaruvchi_ismi: str | None = Field(default=None, max_length=255)
    manzil: str | None = None
    ish_vaqti: str | None = None
    dokon_rasm_url: str | None = None
    logotip_url: str | None = None
    lokatsiya_lat: float | None = None
    lokatsiya_lng: float | None = None
    pasport_oldi_url: str | None = None
    pasport_orqa_url: str | None = None
    selfi_pasport_url: str | None = None
    chek_rasm_url: str | None = None


class SotuvchiDecision(BaseModel):
    holat: str


class PaymentMethodBody(BaseModel):
    turi: str
    nomi: str
    qiymat: str | None = None
    egasi: str | None = None
    qr_rasm_url: str | None = None
    faol: bool = True


class ZoneBody(BaseModel):
    store_id: int | None = None
    hudud_nomi: str
    vaqt_oraligi: str | None = None
    boshlanish_soati: str | None = None
    narx: float = 0
    faol: bool = True


@router.post("/seller-requests")
def create_seller_request(
    payload: SellerRequestBody,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if not user.telegram_id:
        raise HTTPException(403, "Sotuvchi bo'lish uchun avval profilda Telegramni ulang.")
    if payload.dokon_turi not in ("magazin", "kafe"):
        raise HTTPException(400, "dokon_turi magazin yoki kafe bo'lishi kerak.")
    if payload.sorov_turi not in ("yangi", "yangilash", "pro_otish"):
        raise HTTPException(400, "Noto'g'ri sorov_turi.")
    payload.tarif_turi = (payload.tarif_turi or "").strip().lower()
    if payload.tarif_turi not in ("lite", "pro", "kafe"):
        raise HTTPException(400, "tarif_turi lite, pro yoki kafe bo'lishi kerak.")
    # Oshxona Pro tarifida ochiladi (Pro ichida «Magazin yoki Oshxona» tanlanadi). Eski «kafe» tarifi ham ishlaydi.
    if payload.dokon_turi == "kafe" and payload.tarif_turi == "lite":
        raise HTTPException(400, "Oshxona faqat Pro tarifida ochiladi.")
    if payload.tarif_turi == "kafe" and payload.dokon_turi != "kafe":
        raise HTTPException(400, "Kafe tarifi faqat oshxona uchun.")
    data = {k: (v.strip() if isinstance(v, str) else v) for k, v in payload.model_dump().items()}
    data = {k: (v or None) if isinstance(v, str) else v for k, v in data.items()}
    if not data["fish"]:
        raise HTTPException(400, "Ism va familiyani kiriting.")
    # Pasport faqat yangi sotuvchidan so'raladi; yangilash / Pro'ga o'tishda u allaqachon tekshirilgan.
    if payload.sorov_turi == "yangi" and not (data["pasport_oldi_url"] and data["pasport_orqa_url"] and data["selfi_pasport_url"]):
        raise HTTPException(400, "Pasport oldi, pasport orqa va selfi-pasport rasmlari majburiy.")
    if payload.sorov_turi != "yangi" and not data["tel"]:
        mavjud = next((s for s in db.scalars(select(Store)).all() if user.id in (s.admin_ids or [])), None)
        data["tel"] = mavjud.tel if mavjud else None
    data["tel"] = data["tel"] or user.tel
    if payload.sorov_turi == "yangilash" and not data["tel"]:
        data["tel"] = "-"
    if payload.tarif_turi in ("pro", "kafe") and payload.sorov_turi != "yangilash":
        kerak = {"dokon_nomi": "nomi", "manzil": "manzili", "ish_vaqti": "ish vaqti", "tel": "telefon raqami"}
        yoq = [nom for key, nom in kerak.items() if not data[key]]
        if yoq:
            raise HTTPException(400, f"{'Oshxona' if payload.dokon_turi == 'kafe' else 'Magazin'} {', '.join(yoq)} kiritilishi shart.")
    data["dokon_nomi"] = data["dokon_nomi"] or data["fish"]
    if not data["tel"]:
        raise HTTPException(400, "Telefon raqamini kiriting.")
    request = SotuvchiSorovi(user_id=user.id, **data)
    db.add(request)
    db.commit()
    db.refresh(request)
    turi = {"yangi": "Yangi sotuvchi arizasi", "yangilash": "Obunani yangilash arizasi", "pro_otish": "Pro ga o'tish arizasi"}[payload.sorov_turi]
    background.add_task(super_adminlarga, f"🧾 {turi}",
                        f"{data['dokon_nomi']} — {payload.tarif_turi.upper()} ({data['fish']}). Panelda ko'rib chiqing.",
                        {"type": "super_admin", "bolim": "arizalar"})
    return {"id": request.id, "holat": request.holat}


@router.get("/seller-requests")
def seller_requests(db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    requests = db.scalars(select(SotuvchiSorovi).order_by(SotuvchiSorovi.yaratilgan_vaqt.desc())).all()
    return [{
        "id": r.id,
        "user_id": r.user_id,
        "sana": _as_aware(r.yaratilgan_vaqt).isoformat() if r.yaratilgan_vaqt else None,
        "sorov_turi": r.sorov_turi,
        "tarif_turi": r.tarif_turi,
        "dokon_turi": r.dokon_turi,
        "fish": r.fish,
        "tel": r.tel,
        "dokon_nomi": r.dokon_nomi,
        "email": r.email,
        "boshqaruvchi_ismi": r.boshqaruvchi_ismi,
        "manzil": r.manzil,
        "ish_vaqti": r.ish_vaqti,
        "dokon_rasm_url": r.dokon_rasm_url,
        "logotip_url": r.logotip_url,
        "chek_rasm_url": r.chek_rasm_url,
        "ai_ochigan_summa": float(r.ai_ochigan_summa or 0),
        "ai_xulosasi": r.ai_xulosasi,
        "holat": r.holat,
        "pasport_oldi_url": r.pasport_oldi_url,
        "pasport_orqa_url": r.pasport_orqa_url,
        "selfi_pasport_url": r.selfi_pasport_url,
    } for r in requests]


@router.post("/seller-requests/{request_id}/decision")
def seller_decision(
    request_id: int,
    payload: SotuvchiDecision,
    db: Session = Depends(get_db),
    _: User = Depends(require_super_admin),
):
    request = db.get(SotuvchiSorovi, request_id)
    if request is None:
        raise HTTPException(404, "Ariza topilmadi.")
    if payload.holat not in ("tasdiqlandi", "rad_etildi"):
        raise HTTPException(400, "holat tasdiqlandi yoki rad_etildi bo'lishi kerak.")
    if request.holat == payload.holat:
        return {"id": request.id, "holat": request.holat}

    request.holat = payload.holat
    if payload.holat == "tasdiqlandi":
        tarif = db.get(ObunaTarif, request.tarif_id) if request.tarif_id else None
        existing = next(
            (store for store in db.scalars(select(Store)).all()
             if request.user_id in (store.admin_ids or [])),
            None,
        )
        if request.sorov_turi == "yangi":
            existing = None  # a new application never overwrites an existing store
        elif existing is None:
            raise HTTPException(400, "Yangilash uchun foydalanuvchining do'koni topilmadi.")

        fields = dict(
            nomi=request.dokon_nomi, turi=request.dokon_turi, tarif_turi=request.tarif_turi,
            manzil=request.manzil, tel=request.tel, ish_vaqti=request.ish_vaqti,
            boshqaruvchi_ismi=request.boshqaruvchi_ismi or request.fish,
            logo=request.dokon_rasm_url, logotip=request.logotip_url, lokatsiya_lat=request.lokatsiya_lat,
            lokatsiya_lng=request.lokatsiya_lng, pasport_oldi_url=request.pasport_oldi_url,
            pasport_orqa_url=request.pasport_orqa_url, selfi_pasport_url=request.selfi_pasport_url,
            holat="faol", mahsulot_limiti=tarif.mahsulot_limiti if tarif else None,
        )
        if existing and request.sorov_turi == "yangilash":
            # Faqat obunani uzaytirish: do'kon ma'lumotlari o'zgarmaydi.
            store = existing
            store.holat = "faol"
            if tarif:
                store.mahsulot_limiti = tarif.mahsulot_limiti
        elif existing:
            store = existing
            for key, value in fields.items():
                if value is not None or key == "mahsulot_limiti":  # bo'sh maydon eski ma'lumotni o'chirmasin
                    setattr(store, key, value)
        else:
            store = Store(admin_ids=[request.user_id], **fields)
            db.add(store)
        # One paid month; renewing before expiry extends from the current end date.
        current = _as_aware(store.arenda_muddati_tugashi or store.obuna_muddati_tugashi)
        base = current if current and current > _now() else _now()
        store.arenda_muddati_tugashi = store.obuna_muddati_tugashi = base + timedelta(days=30)
        db.flush()

        user = db.get(User, request.user_id)
        if user:
            yangilash = request.sorov_turi == "yangilash"
            boshqaruv = "Oshxona boshqaruvi" if store.turi == "kafe" else "Magazin boshqaruvi"
            sarlavha = "Obuna uzaytirildi" if yangilash else "Xush kelibsiz, sotuvchi!"
            matn = (f"{store.nomi}: obuna yana 30 kunga uzaytirildi." if yangilash
                    else f"«{store.nomi}» tasdiqlandi. Profil → {boshqaruv} bo'limidan tovarlaringizni qo'shing.")
            push_user(db, user, sarlavha, matn, {"type": "store", "store_id": store.id})
            tg_notify(user.telegram_id, f"🎉 {sarlavha}\n\n{matn}")
    else:
        user = db.get(User, request.user_id)
        if user:
            matn = (f"«{request.dokon_nomi}» bo'yicha arizangiz rad etildi. Ma'lumotlarni tekshirib, "
                    "qayta yuboring yoki qo'llab-quvvatlash bilan bog'laning.")
            push_user(db, user, "Ariza rad etildi", matn, {"type": "seller_request", "id": request.id})
            tg_notify(user.telegram_id, f"❌ Ariza rad etildi\n\n{matn}")

    db.commit()
    return {"id": request.id, "holat": request.holat}


@router.post("/tariffs")
def create_tariff(body: TarifBody, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    tarif = ObunaTarif(turi=body.turi, nomi=body.nomi, mahsulot_limiti=body.mahsulot_limiti,
                       oylik_narx=body.oylik_narx, faol=body.faol, tavsif=(body.tavsif or "").strip() or None)
    db.add(tarif)
    db.commit()
    db.refresh(tarif)
    return {"id": tarif.id}


@router.get("/tariffs")
def list_tariffs(db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    tariffs = db.scalars(select(ObunaTarif)).all()
    return [{"id": t.id, "turi": t.turi, "nomi": t.nomi,
             "mahsulot_limiti": t.mahsulot_limiti,
             "oylik_narx": float(t.oylik_narx), "faol": t.faol, "tavsif": t.tavsif} for t in tariffs]


@router.post("/payment-methods")
def create_payment_method(body: PaymentMethodBody, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    item = PlatformaTolovUsuli(**body.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return {"id": item.id}


@router.post("/zones")
def create_zone(body: ZoneBody, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    zone = YetkazishHudud(**body.model_dump())
    db.add(zone)
    db.commit()
    db.refresh(zone)
    return {"id": zone.id}


@router.post("/couriers/{user_id}")
def make_courier(user_id: int, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "Foydalanuvchi topilmadi.")
    user.is_kuryer = True
    db.commit()
    push_user(db, user, "Kuryer huquqi", "Sizga kuryer huquqi berildi.", {"type": "courier"})
    return {"id": user.id, "is_kuryer": True}


@router.post("/platform-setting")
def platform_setting(faqat_platforma_kuryeri: bool, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    setting = db.scalar(select(PlatformaSozlama).limit(1))
    if setting is None:
        setting = PlatformaSozlama(faqat_platforma_kuryeri=faqat_platforma_kuryeri)
        db.add(setting)
    else:
        setting.faqat_platforma_kuryeri = faqat_platforma_kuryeri
    db.commit()
    return {"faqat_platforma_kuryeri": faqat_platforma_kuryeri}


@router.get("/reports")
def reports(db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    by_status = dict(db.execute(select(Order.holat, func.count(Order.id)).group_by(Order.holat)).all())
    paid = db.scalar(select(func.coalesce(func.sum(Order.jami_narx), 0)).where(Order.tolov_holati == "tasdiqlandi")) or 0
    return {
        "users": db.scalar(select(func.count(User.id))) or 0,
        "stores": db.scalar(select(func.count(Store.id))) or 0,
        "active_stores": db.scalar(select(func.count(Store.id)).where(Store.holat == "faol")) or 0,
        "orders": db.scalar(select(func.count(Order.id))) or 0,
        "orders_by_status": by_status,
        "paid_orders_total": float(paid),
        "products": db.scalar(select(func.count(Product.id))) or 0,
        "seller_requests": db.scalar(select(func.count(SotuvchiSorovi.id))) or 0,
        "pending_seller_requests": db.scalar(select(func.count(SotuvchiSorovi.id)).where(SotuvchiSorovi.holat == "kutilmoqda")) or 0,
        "open_complaints": db.scalar(select(func.count(Shikoyat.id)).where(Shikoyat.holat != "hal_qilindi")) or 0,
    }


# ---------- seller: own requests and subscription receipt ----------
@router.get("/seller-requests/mine")
def my_seller_requests(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(select(SotuvchiSorovi).where(SotuvchiSorovi.user_id == user.id).order_by(SotuvchiSorovi.id.desc())).all()
    return [{"id": r.id, "sorov_turi": r.sorov_turi, "tarif_turi": r.tarif_turi, "dokon_nomi": r.dokon_nomi,
             "holat": r.holat, "chek_rasm_url": r.chek_rasm_url, "ai_xulosasi": r.ai_xulosasi} for r in rows]


@router.post("/seller-requests/{request_id}/chek")
def upload_seller_receipt(request_id: int, chek: UploadFile = File(...), db: Session = Depends(get_db),
                          user: User = Depends(get_current_user)):
    request = db.get(SotuvchiSorovi, request_id)
    if request is None or request.user_id != user.id:
        raise HTTPException(404, "Ariza topilmadi.")
    if request.holat != "kutilmoqda":
        raise HTTPException(400, "Ariza allaqachon ko'rib chiqilgan.")
    raw = chek.file.read()
    mime = (chek.content_type or "image/jpeg").lower()
    if not raw or not mime.startswith("image/"):
        raise HTTPException(400, "Chek rasmi kerak.")
    if len(raw) > 8 * 1024 * 1024:
        raise HTTPException(413, "Chek rasmi 8 MB dan oshmasin.")
    media = Media(mime=mime, data=raw, yuklagan_user_id=user.id, maxfiy=True)
    db.add(media)
    db.flush()
    tarif = db.get(ObunaTarif, request.tarif_id) if request.tarif_id else db.scalar(
        select(ObunaTarif).where(ObunaTarif.turi == request.tarif_turi, ObunaTarif.faol.is_(True)).limit(1))
    result = ai.analyze_receipt(raw, mime, float(tarif.oylik_narx) if tarif else 0)
    request.chek_rasm_url = f"/media/db/{media.id}"
    request.ai_ochigan_summa = result.get("summa")
    request.ai_xulosasi = result.get("xulosa")
    db.commit()
    return {"ok": True, "ai_xulosasi": request.ai_xulosasi}


# ---------- tariffs ----------
class TarifPatch(BaseModel):
    turi: str | None = None
    nomi: str | None = None
    mahsulot_limiti: int | None = None
    oylik_narx: float | None = None
    faol: bool | None = None
    tavsif: str | None = Field(default=None, max_length=1000)

    _turi = field_validator("turi")(_tarif_turi)


@router.patch("/tariffs/{tarif_id}")
def update_tariff(tarif_id: int, body: TarifPatch, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    tarif = db.get(ObunaTarif, tarif_id)
    if tarif is None:
        raise HTTPException(404, "Tarif topilmadi.")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(tarif, field, value)
    db.commit()
    return {"id": tarif.id, "ok": True}


@router.delete("/tariffs/{tarif_id}")
def delete_tariff(tarif_id: int, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    tarif = db.get(ObunaTarif, tarif_id)
    if tarif is None:
        raise HTTPException(404, "Tarif topilmadi.")
    db.delete(tarif)
    db.commit()
    return {"ochirildi": True}


# ---------- platform payment methods ----------
class PaymentMethodPatch(BaseModel):
    turi: str | None = None
    nomi: str | None = None
    qiymat: str | None = None
    egasi: str | None = None
    qr_rasm_url: str | None = None
    faol: bool | None = None
    tartib_raqami: int | None = None


@router.get("/payment-methods")
def list_payment_methods(db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    rows = db.scalars(select(PlatformaTolovUsuli).order_by(PlatformaTolovUsuli.tartib_raqami)).all()
    return [{"id": m.id, "turi": m.turi, "nomi": m.nomi, "qiymat": m.qiymat, "egasi": m.egasi,
             "qr_rasm_url": m.qr_rasm_url, "faol": m.faol, "tartib_raqami": m.tartib_raqami} for m in rows]


@router.patch("/payment-methods/{method_id}")
def update_payment_method(method_id: int, body: PaymentMethodPatch, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    item = db.get(PlatformaTolovUsuli, method_id)
    if item is None:
        raise HTTPException(404, "To'lov usuli topilmadi.")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.commit()
    return {"id": item.id, "ok": True}


@router.delete("/payment-methods/{method_id}")
def delete_payment_method(method_id: int, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    item = db.get(PlatformaTolovUsuli, method_id)
    if item is None:
        raise HTTPException(404, "To'lov usuli topilmadi.")
    db.delete(item)
    db.commit()
    return {"ochirildi": True}


# ---------- platform delivery zones ----------
@router.get("/zones")
def list_zones(db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    rows = db.scalars(select(YetkazishHudud).where(YetkazishHudud.store_id.is_(None))).all()
    return [{"id": z.id, "hudud_nomi": z.hudud_nomi, "vaqt_oraligi": z.vaqt_oraligi,
             "boshlanish_soati": z.boshlanish_soati, "narx": float(z.narx), "faol": z.faol} for z in rows]


@router.patch("/zones/{zone_id}")
def update_zone(zone_id: int, body: ZoneBody, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    zone = db.get(YetkazishHudud, zone_id)
    if zone is None or zone.store_id is not None:
        raise HTTPException(404, "Platforma hududi topilmadi.")
    for field, value in body.model_dump(exclude={"store_id"}).items():
        setattr(zone, field, value)
    db.commit()
    return {"id": zone.id, "ok": True}


@router.delete("/zones/{zone_id}")
def delete_zone(zone_id: int, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    zone = db.get(YetkazishHudud, zone_id)
    if zone is None or zone.store_id is not None:
        raise HTTPException(404, "Platforma hududi topilmadi.")
    db.delete(zone)
    db.commit()
    return {"ochirildi": True}


# ---------- people and stores ----------
@router.delete("/couriers/{user_id}")
def remove_courier(user_id: int, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "Foydalanuvchi topilmadi.")
    user.is_kuryer = False
    db.commit()
    return {"id": user.id, "is_kuryer": False}


@router.get("/platform-setting")
def get_platform_setting(db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    setting = db.scalar(select(PlatformaSozlama).limit(1))
    return {"faqat_platforma_kuryeri": bool(setting and setting.faqat_platforma_kuryeri),
            "yetkazish_yoqilgan": bool(setting and setting.yetkazish_yoqilgan)}


class YetkazishBody(BaseModel):
    yoqilgan: bool


@router.post("/yetkazish")
def set_delivery(body: YetkazishBody, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    """Yetkazib berishni yoqish/o'chirish. O'chiq — xaridorlar faqat punktdan olib ketadi."""
    setting = db.scalar(select(PlatformaSozlama).limit(1))
    if setting is None:
        setting = PlatformaSozlama(faqat_platforma_kuryeri=False)
        db.add(setting)
    setting.yetkazish_yoqilgan = body.yoqilgan
    db.commit()
    return {"yetkazish_yoqilgan": body.yoqilgan}


@router.get("/stores")
def all_stores(db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    return [{"id": s.id, "nomi": s.nomi, "turi": s.turi, "tarif_turi": s.tarif_turi, "holat": s.holat,
             "admin_ids": s.admin_ids or [], "mahsulot_limiti": s.mahsulot_limiti,
             "obuna_tugashi": (s.arenda_muddati_tugashi or s.obuna_muddati_tugashi).isoformat()
             if (s.arenda_muddati_tugashi or s.obuna_muddati_tugashi) else None}
            for s in db.scalars(select(Store).order_by(Store.id)).all()]


class StoreStatus(BaseModel):
    holat: str


@router.post("/stores/{store_id}/status")
def set_store_status(store_id: int, body: StoreStatus, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    store = db.get(Store, store_id)
    if store is None:
        raise HTTPException(404, "Do'kon topilmadi.")
    if body.holat not in ("faol", "vaqtincha_toxtatilgan"):
        raise HTTPException(400, "holat faol yoki vaqtincha_toxtatilgan bo'lishi kerak.")
    store.holat = body.holat
    db.commit()
    return {"id": store.id, "holat": store.holat}


@router.post("/stores/{store_id}/admins/{user_id}")
def add_store_admin(store_id: int, user_id: int, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    store, user = db.get(Store, store_id), db.get(User, user_id)
    if store is None or user is None:
        raise HTTPException(404, "Do'kon yoki foydalanuvchi topilmadi.")
    if user_id not in (store.admin_ids or []):
        store.admin_ids = [*(store.admin_ids or []), user_id]
        db.commit()
        push_user(db, user, "Do'kon administratori", f"Siz {store.nomi} do'konining administratori etib tayinlandingiz.", {"type": "store", "store_id": store.id})
    return {"store_id": store.id, "admin_ids": store.admin_ids}


@router.delete("/stores/{store_id}/admins/{user_id}")
def remove_store_admin(store_id: int, user_id: int, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    store = db.get(Store, store_id)
    if store is None:
        raise HTTPException(404, "Do'kon topilmadi.")
    store.admin_ids = [uid for uid in (store.admin_ids or []) if uid != user_id]
    db.commit()
    return {"store_id": store.id, "admin_ids": store.admin_ids}


# ---------- complaints ----------
class ComplaintReply(BaseModel):
    admin_javobi: str
    holat: str = "hal_qilindi"


@router.get("/complaints")
def list_complaints(holat: str | None = None, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    query = select(Shikoyat).order_by(Shikoyat.id.desc())
    if holat:
        query = query.where(Shikoyat.holat == holat)
    return [complaint_out(c) for c in db.scalars(query).all()]


@router.post("/complaints/{complaint_id}/reply")
def reply_complaint(complaint_id: int, body: ComplaintReply, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    complaint = db.get(Shikoyat, complaint_id)
    if complaint is None:
        raise HTTPException(404, "Shikoyat topilmadi.")
    if body.holat not in ("yangi", "korilmoqda", "hal_qilindi"):
        raise HTTPException(400, "holat yangi, korilmoqda yoki hal_qilindi bo'lishi kerak.")
    complaint.admin_javobi = body.admin_javobi.strip()
    complaint.holat = body.holat
    db.commit()
    push_user(db, db.get(User, complaint.user_id), "Shikoyatingizga javob", complaint.admin_javobi[:140],
              {"type": "complaint", "complaint_id": complaint.id})
    return complaint_out(complaint)


# ---------- push broadcast ----------
class BroadcastBody(BaseModel):
    title: str
    body: str


def _send_broadcast(title: str, body: str) -> None:
    with SessionLocal() as db:
        send_push_many(all_tokens(db), title, body, {"type": "broadcast"})


@router.post("/broadcast")
def broadcast(payload: BroadcastBody, background: BackgroundTasks, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    recipients = len(all_tokens(db))  # qurilmalar soni
    background.add_task(_send_broadcast, payload.title.strip(), payload.body.strip())
    return {"yuboriladi": recipients}


# ---------- user lookup, subscription extension, moderation ----------
@router.get("/users/lookup")
def lookup_user(q: str, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    """Find a user by ARZON ID or e-mail (used to assign admins and couriers)."""
    q = q.strip().lstrip("#")
    user = db.get(User, int(q)) if q.isdigit() else db.scalar(select(User).where(User.email == q.lower()))
    if user is None:
        raise HTTPException(404, "Foydalanuvchi topilmadi.")
    return {"id": user.id, "ism": user.ism, "email": user.email, "tel": user.tel, "is_kuryer": user.is_kuryer}


class ExtendBody(BaseModel):
    kunlar: int = 30


@router.post("/stores/{store_id}/extend")
def extend_store(store_id: int, body: ExtendBody, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    store = db.get(Store, store_id)
    if store is None:
        raise HTTPException(404, "Do'kon topilmadi.")
    if not 1 <= body.kunlar <= 366:
        raise HTTPException(400, "kunlar 1 dan 366 gacha bo'lishi kerak.")
    current = _as_aware(store.arenda_muddati_tugashi or store.obuna_muddati_tugashi)
    base = current if current and current > _now() else _now()
    store.arenda_muddati_tugashi = store.obuna_muddati_tugashi = base + timedelta(days=body.kunlar)
    if store.holat == "vaqtincha_toxtatilgan":
        store.holat = "faol"
    db.commit()
    return {"id": store.id, "holat": store.holat, "obuna_tugashi": store.obuna_muddati_tugashi.isoformat()}


@router.delete("/stores/{store_id}")
def delete_store(store_id: int, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    store = db.get(Store, store_id)
    if store is None:
        raise HTTPException(404, "Do'kon topilmadi.")
    db.delete(store)
    db.commit()
    return {"ochirildi": True}


@router.get("/products")
def moderation_products(store_id: int | None = None, db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    query = select(Product).order_by(Product.id.desc()).limit(300)
    if store_id is not None:
        query = query.where(Product.store_id == store_id)
    stores = {s.id: s.nomi for s in db.scalars(select(Store)).all()}
    return [{"id": p.id, "store_id": p.store_id, "store_nomi": stores.get(p.store_id), "nomi": p.nomi,
             "narxi": float(p.narxi), "kategoriya": p.kategoriya, "stop_list": p.stop_list} for p in db.scalars(query).all()]
