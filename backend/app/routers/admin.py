"""ARZON 2.0 admin router (native users and Expo push)."""
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Product, PromoCode, Store, PickupPoint, Order, User, YetkazishHudud
from ..security import require_admin, check_store_access, get_admin_store_ids, is_super_admin
from ..models import _as_aware, _now, qaynoq_faol, skidka_faol, sotuv_narxi, umumiy_foiz
from ..services.aksiya import narx_ogohlantirishi, ogohlantirish_yuborish, sovga_xabarlari, xaridni_sanash
from ..services.qr import kodni_ajrat, rasmdan_oqish
from ..services.push import all_tokens, push_store_admins, push_user, send_push_many

router = APIRouter(prefix="/api/admin", tags=["admin"])


class VariantBody(BaseModel):
    nomi: str = Field(min_length=1, max_length=40)
    narx: float = Field(ge=0)


class ProductBody(BaseModel):
    nomi: str
    narxi: float = Field(ge=0)
    kategoriya: str | None = None
    holat_turi: str = "yangi"
    holat_izohi: str | None = None
    porsiya: str | None = None
    tayyorlanish_daq: int | None = None
    stop_list: bool = False
    rasm_url: str | None = None
    rasm_urls: list[str] | None = None
    tavsif: str | None = None
    miqdor: int | None = Field(default=None, ge=0)
    skidka_foizi: int = Field(default=0, ge=0, le=100)
    skidka_muddati: datetime | None = None
    olcham: str | None = Field(default=None, max_length=64)
    rang: str | None = Field(default=None, max_length=64)
    rasm_nisbati: str | None = Field(default=None, max_length=8)
    korinish: str | None = Field(default=None, max_length=16)
    birlik: str | None = Field(default=None, max_length=16)
    qadam: int | None = Field(default=None, ge=1, le=100000)
    variant_turi: str | None = Field(default=None, max_length=32)
    variantlar: list[VariantBody] | None = Field(default=None, max_length=30)

    @field_validator("variantlar")
    @classmethod
    def _variantlar(cls, v):
        if not v:
            return None
        nomlar = [x.nomi.strip() for x in v]
        if len(set(n.lower() for n in nomlar)) != len(nomlar):
            raise ValueError("Variant nomlari takrorlanmasin.")
        return v

    def toza(self, **kw) -> dict:
        d = self.model_dump(**kw)
        if "variantlar" in d:
            d["variantlar"] = [{"nomi": x["nomi"].strip(), "narx": x["narx"]} for x in (d["variantlar"] or [])] or None
            if d["variantlar"]:  # asosiy narx — eng arzon variant (katalogda «...dan» ko'rinadi)
                d["narxi"] = min(x["narx"] for x in d["variantlar"])
        for k in ("olcham", "rang", "birlik", "variant_turi"):
            if isinstance(d.get(k), str):
                d[k] = d[k].strip() or None
        return d


DOKON_RASM_MAX = 6


class StoreProfile(BaseModel):
    nomi: str | None = None
    boshqaruvchi_ismi: str | None = None
    logo: str | None = None
    rasmlar: list[str] | None = Field(default=None, max_length=DOKON_RASM_MAX)
    logotip: str | None = None
    manzil: str | None = None
    tel: str | None = None
    ish_vaqti: str | None = None
    lokatsiya_lat: float | None = None
    lokatsiya_lng: float | None = None
    ochiq: bool | None = None
    tayyorlanish_vaqti: int | None = None
    yetkazish_rejimi: str | None = None
    kuryer_narxi: float | None = Field(default=None, ge=0)
    tolov_usullari: list[dict] | None = None


class PickupBody(BaseModel):
    nomi: str
    manzil: str
    ish_vaqti: str | None = None
    rasm_url: str | None = None
    lokatsiya_lat: float | None = None
    lokatsiya_lng: float | None = None
    google_maps_link: str | None = None


class PromoBody(BaseModel):
    kod: str
    chegirma_foizi: int = Field(ge=0, le=100)
    muddat: str | None = None


@router.patch("/stores/{store_id}")
def update_store(store_id: int, payload: StoreProfile, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    store = check_store_access(admin_id, store_id, db)
    if payload.yetkazish_rejimi is not None and payload.yetkazish_rejimi not in ("ozi", "platforma"):
        raise HTTPException(400, "yetkazish_rejimi 'ozi' yoki 'platforma' bo'lishi kerak.")
    data = payload.model_dump(exclude_unset=True)
    if "rasmlar" in data:
        # Birinchi rasm — asosiy: katalog kartochkalari `logo` ni ko'rsatadi, shuning uchun sinxron.
        data["rasmlar"] = [r.strip() for r in (data["rasmlar"] or []) if r and r.strip()][:DOKON_RASM_MAX]
        data["logo"] = data["rasmlar"][0] if data["rasmlar"] else None
    elif "logo" in data:
        rest = [r for r in (store.rasmlar or [])[1:] if r]
        data["rasmlar"] = ([data["logo"]] + rest) if data["logo"] else rest
    for field, value in data.items():
        setattr(store, field, value)
    db.commit()
    db.refresh(store)
    return {"id": store.id, "ok": True}


@router.post("/stores/{store_id}/products")
def add_product(store_id: int, payload: ProductBody, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    store = check_store_access(admin_id, store_id, db)
    if store.holat != "faol":
        raise HTTPException(403, "Do'kon sotish uchun faol emas.")
    if store.mahsulot_limiti is not None:
        count = db.scalar(select(func.count(Product.id)).where(Product.store_id == store_id)) or 0
        if count >= store.mahsulot_limiti:
            raise HTTPException(400, "Mahsulot limiti to'lgan.")
    product = Product(store_id=store_id, **payload.toza())
    if product.skidka_foizi:
        product.yakuniy_narx = round(product.narxi * (100 - product.skidka_foizi) / 100, 2)
    db.add(product)
    db.commit()
    db.refresh(product)
    push_store_admins(db, store, "Mahsulot qo'shildi", product.nomi, {"type": "product", "product_id": product.id})
    return {"id": product.id, "nomi": product.nomi}


@router.patch("/products/{product_id}")
def update_product(product_id: int, payload: ProductBody, background: BackgroundTasks,
                   admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(404, "Mahsulot topilmadi.")
    store = check_store_access(admin_id, product.store_id, db)
    eski_narx = float(product.narxi)
    eski_skidka = product.skidka_foizi if skidka_faol(product) else 0
    updates = payload.toza(exclude_unset=True)
    for field, value in updates.items():
        setattr(product, field, value)
    if product.skidka_foizi:
        product.yakuniy_narx = round(product.narxi * (100 - product.skidka_foizi) / 100, 2)
    else:
        product.yakuniy_narx = None
    # 🎁 Aksiya davomida narxni oshirish / chegirmani olib tashlash — xaridor sovg'a uchun yashirin to'laydi.
    sabablar = []
    if float(product.narxi) > eski_narx:
        sabablar.append(f"narx oshirildi {eski_narx:,.0f} → {float(product.narxi):,.0f} som".replace(",", " "))
    yangi_skidka = product.skidka_foizi if skidka_faol(product) else 0
    if yangi_skidka < eski_skidka:
        sabablar.append(f"chegirma {eski_skidka}% → {yangi_skidka}%" + (" (olib tashlandi)" if not yangi_skidka else ""))
    ogoh = narx_ogohlantirishi(db, product, sabablar)
    db.commit()
    db.refresh(product)
    if ogoh:
        background.add_task(ogohlantirish_yuborish, store.id, store.nomi, ogoh)
    return {"id": product.id, "ok": True, "ogohlantirish": ogoh}


class QaynoqBody(BaseModel):
    foiz: int = Field(ge=5, le=90)
    soat: int = Field(ge=1, le=72)
    xabar: bool = True


QAYNOQ_XABAR_ORALIGI = timedelta(hours=24)


@router.post("/products/{product_id}/qaynoq")
def start_hot_deal(product_id: int, body: QaynoqBody, background: BackgroundTasks,
                   admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    """🔥 Qaynoq chegirma: oddiy chegirmaga qo'shimcha, `soat` davomida. Xaridorlarga xabar — do'kondan sutkada bir marta."""
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(404, "Mahsulot topilmadi.")
    store = check_store_access(admin_id, product.store_id, db)
    hozir = _now()
    product.qaynoq_foizi = body.foiz
    product.qaynoq_tugash = hozir + timedelta(hours=body.soat)
    xabar_yuborildi = False
    oxirgi = _as_aware(store.qaynoq_xabar_vaqti)
    if body.xabar and store.holat == "faol" and (oxirgi is None or hozir - oxirgi >= QAYNOQ_XABAR_ORALIGI):
        tokens = all_tokens(db, exclude_user_ids=store.admin_ids or [])
        if tokens:
            store.qaynoq_xabar_vaqti = hozir
            muddat = f"{body.soat} soat" if body.soat < 48 else f"{body.soat // 24} kun"
            background.add_task(send_push_many, tokens, f"🔥 Qaynoq narx: −{umumiy_foiz(product, hozir)}%",
                                f"{product.nomi} — {store.nomi}da faqat {muddat}!",
                                {"type": "product", "product_id": product.id})
            xabar_yuborildi = True
    db.commit()
    keyingi = _as_aware(store.qaynoq_xabar_vaqti)
    return {"ok": True, "sotuv_narxi": sotuv_narxi(product, hozir), "umumiy_foiz": umumiy_foiz(product, hozir),
            "qaynoq_tugash": product.qaynoq_tugash.isoformat(), "xabar_yuborildi": xabar_yuborildi,
            "keyingi_xabar": (keyingi + QAYNOQ_XABAR_ORALIGI).isoformat() if keyingi else None}


@router.delete("/products/{product_id}/qaynoq")
def stop_hot_deal(product_id: int, background: BackgroundTasks,
                  admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(404, "Mahsulot topilmadi.")
    store = check_store_access(admin_id, product.store_id, db)
    ogoh = narx_ogohlantirishi(db, product, [f"🔥 qaynoq −{product.qaynoq_foizi}% chegirma muddatidan oldin to'xtatildi"]) \
        if qaynoq_faol(product) else None
    product.qaynoq_foizi, product.qaynoq_tugash = 0, None
    db.commit()
    if ogoh:
        background.add_task(ogohlantirish_yuborish, store.id, store.nomi, ogoh)
    return {"ok": True, "ogohlantirish": ogoh}


@router.delete("/products/{product_id}")
def delete_product(product_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(404, "Mahsulot topilmadi.")
    check_store_access(admin_id, product.store_id, db)
    db.delete(product)
    db.commit()
    return {"ochirildi": True}


@router.post("/stores/{store_id}/pickup-points")
def add_pickup(store_id: int, payload: PickupBody, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    store = check_store_access(admin_id, store_id, db)
    if store.tarif_turi == "lite" and (not payload.rasm_url or payload.lokatsiya_lat is None or payload.lokatsiya_lng is None):
        raise HTTPException(400, "Lite punkt uchun rasm va GPS majburiy.")
    pp = PickupPoint(store_id=store_id, **payload.model_dump())
    db.add(pp)
    db.commit()
    db.refresh(pp)
    return {"id": pp.id, "nomi": pp.nomi}


@router.post("/stores/{store_id}/promo")
def add_promo(store_id: int, payload: PromoBody, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    check_store_access(admin_id, store_id, db)
    muddat = datetime.fromisoformat(payload.muddat) if payload.muddat else None
    promo = PromoCode(store_id=store_id, kod=payload.kod.strip(), chegirma_foizi=payload.chegirma_foizi, muddat=muddat)
    db.add(promo)
    db.commit()
    db.refresh(promo)
    return {"id": promo.id, "kod": promo.kod}


@router.get("/stores/{store_id}/promo")
def list_promo(store_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    check_store_access(admin_id, store_id, db)
    promos = db.scalars(select(PromoCode).where(PromoCode.store_id == store_id)).all()
    return [{"id": p.id, "kod": p.kod, "chegirma_foizi": p.chegirma_foizi,
             "muddat": p.muddat.isoformat() if p.muddat else None} for p in promos]


@router.delete("/promo/{promo_id}")
def delete_promo(promo_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    promo = db.get(PromoCode, promo_id)
    if promo is None:
        raise HTTPException(404, "Promo topilmadi.")
    check_store_access(admin_id, promo.store_id, db)
    db.delete(promo)
    db.commit()
    return {"ochirildi": True}


@router.post("/orders/{order_id}/accept")
def accept_order(order_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Buyurtma topilmadi.")
    check_store_access(admin_id, order.store_id, db)
    if order.tolov_holati != "tasdiqlandi":
        raise HTTPException(400, "To'lov avval tasdiqlanishi kerak.")
    if order.holat != "yangi":
        raise HTTPException(400, "Buyurtma allaqachon qabul qilingan yoki yopilgan.")

    for item in order.mahsulotlar or []:
        product = db.get(Product, item.get("product_id"))
        if product and product.miqdor is not None:
            quantity = int(item.get("soni", 0))
            if product.miqdor < quantity:
                raise HTTPException(400, f"'{product.nomi}' omborida yetarli mahsulot yo'q.")

    order.holat = "tayyorlanmoqda"
    order.tasdiqlangan_vaqt = datetime.now(timezone.utc)
    for item in order.mahsulotlar or []:
        product = db.get(Product, item.get("product_id"))
        if product and product.miqdor is not None:
            product.miqdor = max(0, product.miqdor - int(item.get("soni", 0)))
    db.commit()
    push_user(db, db.get(User, order.user_id), "Buyurtma qabul qilindi", "Buyurtmangiz tayyorlanmoqda.", {"type": "order", "order_id": order.id})
    return {"id": order.id, "holat": order.holat}


@router.post("/orders/{order_id}/payment/accept")
def accept_payment(order_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Buyurtma topilmadi.")
    check_store_access(admin_id, order.store_id, db)
    if order.holat != "tolov_kutilmoqda":
        raise HTTPException(400, "Buyurtma to'lov kutish holatida emas.")
    if not order.chek_rasm_url:
        raise HTTPException(400, "To'lov cheki hali yuklanmagan.")
    expected = float(order.oldindan_summa or order.jami_narx)
    if order.ai_ochigan_summa is not None and abs(float(order.ai_ochigan_summa) - expected) <= 1:
        order.ai_xulosasi = "mos_keladi"
    order.tolov_holati = "tasdiqlandi"
    order.holat = "yangi"
    sovga = xaridni_sanash(db, order)  # 🎁 aksiya: bu xaridga sovg'a kodi chiqdimi
    db.commit()
    push_user(db, db.get(User, order.user_id), "To'lov tasdiqlandi", "Buyurtmangiz do'konga yuborildi.", {"type": "order", "order_id": order.id})
    if sovga:
        sovga_xabarlari(db, sovga, order)
    return {"id": order.id, "tolov_holati": order.tolov_holati, "ai_xulosasi": order.ai_xulosasi}


@router.post("/orders/{order_id}/payment/reject")
def reject_receipt(order_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Buyurtma topilmadi.")
    check_store_access(admin_id, order.store_id, db)
    if order.tolov_holati != "kutilmoqda":
        raise HTTPException(400, "Bu to'lov allaqachon yakunlangan.")
    order.tolov_holati = "rad_etildi"
    order.holat = "bekor_qilindi"
    db.commit()
    push_user(db, db.get(User, order.user_id), "To'lov rad etildi", "Buyurtma cheki tasdiqlanmadi.", {"type": "order", "order_id": order.id})
    return {"id": order.id, "tolov_holati": order.tolov_holati}


class ZoneBody(BaseModel):
    hudud_nomi: str
    vaqt_oraligi: str | None = None
    boshlanish_soati: str | None = None
    narx: float = Field(default=0, ge=0)
    faol: bool = True


def _zone_out(z: YetkazishHudud) -> dict:
    return {"id": z.id, "hudud_nomi": z.hudud_nomi, "vaqt_oraligi": z.vaqt_oraligi,
            "boshlanish_soati": z.boshlanish_soati, "narx": float(z.narx), "faol": z.faol}


@router.get("/stores")
def my_stores(admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    admin = db.get(User, admin_id)
    stores = db.scalars(select(Store)).all() if is_super_admin(admin) else [
        s for s in db.scalars(select(Store)).all() if s.id in get_admin_store_ids(admin_id, db)]
    ids = [s.id for s in stores]
    mahsulot_soni = dict(db.execute(select(Product.store_id, func.count(Product.id))
                                    .where(Product.store_id.in_(ids)).group_by(Product.store_id)).all()) if ids else {}
    yangi_soni = dict(db.execute(select(Order.store_id, func.count(Order.id))
                                 .where(Order.store_id.in_(ids), Order.holat == "yangi")
                                 .group_by(Order.store_id)).all()) if ids else {}
    # Sotuvchi harakatini kutayotgan cheklar ham «yangi» hisobiga kiradi — aks holda chek ko'rinmay qoladi.
    chek_soni = dict(db.execute(select(Order.store_id, func.count(Order.id))
                                .where(Order.store_id.in_(ids), Order.holat == "tolov_kutilmoqda",
                                       Order.tolov_holati == "kutilmoqda", Order.chek_rasm_url.is_not(None))
                                .group_by(Order.store_id)).all()) if ids else {}
    punkt_soni = dict(db.execute(select(PickupPoint.store_id, func.count(PickupPoint.id))
                                 .where(PickupPoint.store_id.in_(ids), PickupPoint.holat == "faol",
                                        PickupPoint.rasm_url.is_not(None), PickupPoint.lokatsiya_lat.is_not(None))
                                 .group_by(PickupPoint.store_id)).all()) if ids else {}
    return [{"id": s.id, "nomi": s.nomi, "turi": s.turi, "tarif_turi": s.tarif_turi, "holat": s.holat,
             "logo": s.logo, "logotip": s.logotip, "manzil": s.manzil, "ish_vaqti": s.ish_vaqti,
             "mahsulot_soni": mahsulot_soni.get(s.id, 0), "yangi_buyurtmalar": yangi_soni.get(s.id, 0) + chek_soni.get(s.id, 0),
             "chek_kutmoqda": chek_soni.get(s.id, 0), "punktlar_soni": punkt_soni.get(s.id, 0),
             "ochiq": s.ochiq, "yetkazish_rejimi": s.yetkazish_rejimi, "mahsulot_limiti": s.mahsulot_limiti,
             "tolov_usullari": s.tolov_usullari or [],
             "obuna_tugashi": (s.arenda_muddati_tugashi or s.obuna_muddati_tugashi).isoformat()
             if (s.arenda_muddati_tugashi or s.obuna_muddati_tugashi) else None} for s in stores]


@router.get("/stores/{store_id}/orders")
def store_orders(store_id: int, holat: str | None = None, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    check_store_access(admin_id, store_id, db)
    query = select(Order).where(Order.store_id == store_id).order_by(Order.id.desc())
    if holat:
        query = query.where(Order.holat == holat)
    from .orders import narx_tafsiloti
    result = []
    for o in db.scalars(query).all():
        buyer = db.get(User, o.user_id)
        result.append({
            "id": o.id, "holat": o.holat, "tolov_holati": o.tolov_holati, "mahsulotlar": o.mahsulotlar,
            "jami_narx": float(o.jami_narx), "oldindan_summa": float(o.oldindan_summa),
            "qoldiq_summa": float(o.qoldiq_summa), "yetkazish_turi": o.yetkazish_turi,
            "yetkazish_rejimi": o.yetkazish_rejimi, "manzil": o.manzil, "hudud_nomi": o.hudud_nomi,
            "chek_rasm_url": o.chek_rasm_url, "ai_ochigan_summa": float(o.ai_ochigan_summa) if o.ai_ochigan_summa is not None else None,
            "ai_xulosasi": o.ai_xulosasi, "mijoz_ism": buyer.ism if buyer else None, "mijoz_tel": buyer.tel if buyer else None,
            "yaratilgan_vaqt": o.yaratilgan_vaqt.isoformat() if o.yaratilgan_vaqt else None,
            "promo_kod": o.promo_kod, "promo_foiz": o.promo_foiz,
            "yetkazish_narxi": float(o.yetkazish_narxi or 0), "qaytarilgan_summa": float(o.qaytarilgan_summa or 0),
            "tarix": {**(o.tarix or {}), **({"tasdiqlandi": _as_aware(o.tasdiqlangan_vaqt).isoformat()}
                      if o.tasdiqlangan_vaqt and o.tolov_holati == "tasdiqlandi" and "tasdiqlandi" not in (o.tarix or {}) else {})},
            **narx_tafsiloti(db, o)})  # rasm, variant, asl narx — sotuvchi ham aniq ko'rsin
    return result


@router.post("/orders/{order_id}/tayyor")
def order_ready(order_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    """Punktdan olinadigan buyurtma tayyor — xaridorga «keling, olib keting» xabari boradi."""
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Buyurtma topilmadi.")
    store = check_store_access(admin_id, order.store_id, db)
    if order.yetkazish_turi != "pickup":
        raise HTTPException(400, "Bu buyurtma yetkazib beriladi — «tayyor» faqat punktdan olinadiganlar uchun.")
    if order.holat != "tayyorlanmoqda":
        raise HTTPException(400, "Avval buyurtmani qabul qiling.")
    order.holat = "tayyor"
    db.commit()
    from .orders import olish_joyi
    joy = olish_joyi(db, order, store) or {}
    qayerda = " — ".join(x for x in (joy.get("nomi"), joy.get("manzil")) if x)
    push_user(db, db.get(User, order.user_id), "✅ Buyurtmangiz tayyor!",
              f"Olib ketishingiz mumkin{': ' + qayerda if qayerda else ''}. QR kodni ko'rsating.",
              {"type": "order", "order_id": order.id})
    return {"id": order.id, "holat": order.holat}


@router.post("/orders/{order_id}/delivered")
def handed_over(order_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    """Seller hands the goods over: pickup orders and orders the store delivers itself."""
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Buyurtma topilmadi.")
    check_store_access(admin_id, order.store_id, db)
    if order.yetkazish_turi == "kuryer" and order.yetkazish_rejimi == "platforma":
        raise HTTPException(400, "Bu buyurtmani platforma kuryeri topshiradi.")
    if order.holat not in ("tayyorlanmoqda", "tayyor", "yolda"):
        raise HTTPException(400, "Buyurtma topshirilgan yoki hali qabul qilinmagan." if order.holat != "topshirildi"
                            else "Bu buyurtma allaqachon topshirilgan.")
    order.holat = "topshirildi"
    db.commit()
    push_user(db, db.get(User, order.user_id), "Buyurtma topshirildi", "Xaridingiz uchun rahmat!", {"type": "order", "order_id": order.id})
    return {"id": order.id, "holat": order.holat}


@router.get("/stores/{store_id}/products")
def store_products(store_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    check_store_access(admin_id, store_id, db)
    rows = db.scalars(select(Product).where(Product.store_id == store_id).order_by(Product.id.desc())).all()
    hozir = _now()
    # Tahrirlash sahifasi shu ma'lumotdan to'ldiriladi — hamma maydon bo'lishi shart (aks holda saqlashda o'chib ketadi).
    return [{"id": p.id, "nomi": p.nomi, "narxi": float(p.narxi),
             "yakuniy_narx": float(p.yakuniy_narx) if p.yakuniy_narx is not None else None,
             "skidka_foizi": p.skidka_foizi,
             "skidka_muddati": _as_aware(p.skidka_muddati).isoformat() if p.skidka_muddati else None,
             "kategoriya": p.kategoriya, "holat_turi": p.holat_turi, "holat_izohi": p.holat_izohi,
             "miqdor": p.miqdor, "stop_list": p.stop_list, "porsiya": p.porsiya, "tayyorlanish_daq": p.tayyorlanish_daq,
             "olcham": p.olcham, "rang": p.rang, "tavsif": p.tavsif, "rasm_url": p.rasm_url,
             "rasm_urls": p.rasm_urls or [], "rasm_nisbati": p.rasm_nisbati,
             "birlik": p.birlik, "qadam": p.qadam, "variant_turi": p.variant_turi, "variantlar": p.variantlar or [],
             "korinish": p.korinish or "ommaviy",
             "sotuv_narxi": sotuv_narxi(p, hozir), "umumiy_foiz": umumiy_foiz(p, hozir),
             "qaynoq_foizi": p.qaynoq_foizi if qaynoq_faol(p, hozir) else 0,
             "qaynoq_tugash": _as_aware(p.qaynoq_tugash).isoformat() if qaynoq_faol(p, hozir) else None}
            for p in rows]


@router.get("/stores/{store_id}/pickup-points")
def list_pickups(store_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    check_store_access(admin_id, store_id, db)
    rows = db.scalars(select(PickupPoint).where(PickupPoint.store_id == store_id)).all()
    return [{"id": r.id, "nomi": r.nomi, "manzil": r.manzil, "ish_vaqti": r.ish_vaqti, "rasm_url": r.rasm_url,
             "lokatsiya_lat": float(r.lokatsiya_lat) if r.lokatsiya_lat is not None else None,
             "lokatsiya_lng": float(r.lokatsiya_lng) if r.lokatsiya_lng is not None else None,
             "google_maps_link": r.google_maps_link, "holat": r.holat} for r in rows]


@router.delete("/pickup-points/{point_id}")
def delete_pickup(point_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    point = db.get(PickupPoint, point_id)
    if point is None:
        raise HTTPException(404, "Punkt topilmadi.")
    store = check_store_access(admin_id, point.store_id, db)
    if store.tarif_turi == "lite":
        others = db.scalar(select(func.count(PickupPoint.id)).where(PickupPoint.store_id == store.id, PickupPoint.id != point.id)) or 0
        if others == 0:
            raise HTTPException(400, "Lite do'konda kamida bitta punkt bo'lishi kerak.")
    db.delete(point)
    db.commit()
    return {"ochirildi": True}


@router.get("/stores/{store_id}/zones")
def store_zones(store_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    check_store_access(admin_id, store_id, db)
    return [_zone_out(z) for z in db.scalars(select(YetkazishHudud).where(YetkazishHudud.store_id == store_id)).all()]


@router.post("/stores/{store_id}/zones")
def add_zone(store_id: int, payload: ZoneBody, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    check_store_access(admin_id, store_id, db)
    zone = YetkazishHudud(store_id=store_id, **payload.model_dump())
    db.add(zone)
    db.commit()
    db.refresh(zone)
    return _zone_out(zone)


@router.patch("/zones/{zone_id}")
def update_zone(zone_id: int, payload: ZoneBody, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    zone = db.get(YetkazishHudud, zone_id)
    if zone is None or zone.store_id is None:
        raise HTTPException(404, "Hudud topilmadi.")
    check_store_access(admin_id, zone.store_id, db)
    for field, value in payload.model_dump().items():
        setattr(zone, field, value)
    db.commit()
    return _zone_out(zone)


@router.delete("/zones/{zone_id}")
def delete_zone(zone_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    zone = db.get(YetkazishHudud, zone_id)
    if zone is None or zone.store_id is None:
        raise HTTPException(404, "Hudud topilmadi.")
    check_store_access(admin_id, zone.store_id, db)
    db.delete(zone)
    db.commit()
    return {"ochirildi": True}


class VerifyCodeBody(BaseModel):
    kod: str = Field(min_length=1, max_length=64)  # 6 belgili kod yoki QR matni «ARZON:XXXXXX»


@router.post("/qr-oqish")
async def read_qr(rasm: UploadFile = File(...), admin_id: int = Depends(require_admin)):
    """Kamera moduli yo'q eski ilova: sotuvchi QR ni suratga oladi — server o'qib beradi."""
    raw = await rasm.read()
    if not raw or len(raw) > 10 * 1024 * 1024:
        raise HTTPException(400, "Rasm bo'sh yoki juda katta.")
    matn = rasmdan_oqish(raw)
    if not matn:
        raise HTTPException(422, "Rasmda QR kod topilmadi. Yaqinroqdan, tiniq qilib suratga oling.")
    return {"matn": matn, "kod": kodni_ajrat(matn)}


@router.post("/stores/{store_id}/verify-code")
def verify_pickup_code(store_id: int, payload: VerifyCodeBody, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    """Seller checks the buyer's order code at the pickup point before handing the goods over."""
    check_store_access(admin_id, store_id, db)
    from .orders import narx_tafsiloti
    kod = kodni_ajrat(payload.kod)
    order = db.scalar(select(Order).where(Order.store_id == store_id, Order.kod == kod))
    if order is None or order.tolov_holati != "tasdiqlandi":
        raise HTTPException(404, "Bunday kodli to'langan buyurtma bu do'konda topilmadi.")
    buyer = db.get(User, order.user_id)
    return {"id": order.id, "kod": order.kod, "holat": order.holat, "yetkazish_turi": order.yetkazish_turi,
            "mahsulotlar": order.mahsulotlar, "jami_narx": float(order.jami_narx),
            "qoldiq_summa": float(order.qoldiq_summa), "mijoz_ism": buyer.ism if buyer else None,
            "mijoz_tel": buyer.tel if buyer else None, "oldindan_summa": float(order.oldindan_summa),
            "tolov_holati": order.tolov_holati, "promo_kod": order.promo_kod, "promo_foiz": order.promo_foiz,
            "yetkazish_narxi": float(order.yetkazish_narxi or 0), **narx_tafsiloti(db, order)}
