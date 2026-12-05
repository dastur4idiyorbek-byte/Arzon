"""ARZON 2.0 checkout and order APIs."""
from decimal import Decimal
import secrets
from fastapi import APIRouter, Depends, HTTPException, File, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import ai
from ..database import get_db
from ..models import (sotuv_narxi, variant_narxi, Order, Product, Store, PickupPoint, PromoCode, User, Media, YetkazishHudud,
                      PlatformaSozlama, _now, _as_aware)
from ..security import get_current_user
from ..services.push import push_store_admins

router = APIRouter(prefix="/api", tags=["orders"])


class CartItem(BaseModel):
    product_id: int
    soni: int = Field(ge=1)
    olcham: str | None = Field(default=None, max_length=40)
    rang: str | None = Field(default=None, max_length=40)
    variant: str | None = Field(default=None, max_length=40)


class CheckoutRequest(BaseModel):
    items: list[CartItem]
    promo_kod: str | None = None
    yetkazish_turi: str = "kuryer"
    manzil: str | None = None
    lokatsiya_lat: float | None = None
    lokatsiya_lng: float | None = None
    pickup_point_id: int | None = None
    hudud_id: int | None = None


def _money(value) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.01"))


def _punktlar_bor(db: Session, store_id: int) -> bool:
    return db.scalar(select(PickupPoint.id).where(PickupPoint.store_id == store_id, PickupPoint.holat == "faol",
                                                  PickupPoint.rasm_url.is_not(None), PickupPoint.lokatsiya_lat.is_not(None)).limit(1)) is not None


def _faqat_platforma(db: Session) -> bool:
    setting = db.scalar(select(PlatformaSozlama).limit(1))
    return bool(setting and setting.faqat_platforma_kuryeri)


def yetkazish_yoqilgan(db: Session) -> bool:
    setting = db.scalar(select(PlatformaSozlama).limit(1))
    return bool(setting and setting.yetkazish_yoqilgan)


@router.get("/sozlamalar")
def public_settings(db: Session = Depends(get_db)):
    """Ilova uchun ochiq sozlamalar: yetkazib berish yoqilganmi (o'chiq bo'lsa — faqat punktdan olib ketish)."""
    return {"yetkazish_yoqilgan": yetkazish_yoqilgan(db)}


def olish_joyi(db: Session, o: Order, store: Store | None) -> dict | None:
    """Xaridor buyurtmani qayerdan olib ketadi: tanlangan punkt yoki (punkt bo'lmasa) do'kon manzili."""
    if o.yetkazish_turi != "pickup":
        return None
    pp = db.get(PickupPoint, o.pickup_point_id) if o.pickup_point_id else None
    if pp is not None:
        return {"nomi": pp.nomi, "manzil": pp.manzil, "ish_vaqti": pp.ish_vaqti,
                "lat": float(pp.lokatsiya_lat) if pp.lokatsiya_lat is not None else None,
                "lng": float(pp.lokatsiya_lng) if pp.lokatsiya_lng is not None else None,
                "google_maps_link": pp.google_maps_link, "rasm_url": pp.rasm_url}
    if store is None:
        return None
    return {"nomi": store.nomi, "manzil": store.manzil, "ish_vaqti": store.ish_vaqti,
            "lat": float(store.lokatsiya_lat) if store.lokatsiya_lat is not None else None,
            "lng": float(store.lokatsiya_lng) if store.lokatsiya_lng is not None else None,
            "google_maps_link": None, "rasm_url": None, "tel": store.tel}


def _new_order_code(db: Session) -> str:
    # The code is not returned to the buyer until payment approval.
    for _ in range(25):
        code = secrets.token_hex(3).upper()
        if db.scalar(select(Order.id).where(Order.kod == code)) is None:
            return code
    raise HTTPException(503, "Buyurtma kodi yaratilmadi, qayta urinib ko'ring.")


@router.post("/checkout")
def checkout(payload: CheckoutRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if not payload.items:
        raise HTTPException(400, "Savat bo'sh.")
    if payload.yetkazish_turi not in ("kuryer", "pickup"):
        raise HTTPException(400, "yetkazish_turi kuryer yoki pickup bo'lishi kerak.")
    yetkazish_bor = yetkazish_yoqilgan(db)
    if payload.yetkazish_turi == "kuryer" and yetkazish_bor and not (payload.manzil or "").strip() and payload.lokatsiya_lat is None:
        raise HTTPException(400, "Kuryer uchun manzil yoki lokatsiya majburiy.")

    grouped: dict[int, list[tuple[Product, CartItem]]] = {}
    for item in payload.items:
        product = db.get(Product, item.product_id)
        if product is None:
            raise HTTPException(404, f"Mahsulot topilmadi: {item.product_id}")
        if product.stop_list:
            raise HTTPException(400, f"'{product.nomi}' stop-listda.")
        if product.miqdor is not None and (product.miqdor <= 0 or item.soni > product.miqdor):
            raise HTTPException(400, f"'{product.nomi}' yetarli miqdorda emas.")
        grouped.setdefault(product.store_id, []).append((product, item))

    created = []
    # Validate all stores and calculate every order before adding any rows.
    for store_id, lines in grouped.items():
        store = db.get(Store, store_id)
        if store is None:
            raise HTTPException(404, "Do'kon topilmadi.")
        if store.holat != "faol":
            raise HTTPException(403, "Do'kon sotish uchun faol emas.")

        total = _money(0)
        product_json = []
        promo_info = None
        for product, item in lines:
            if product.variantlar:
                vnarx = variant_narxi(product, item.variant)
                if vnarx is None:
                    raise HTTPException(400, f"'{product.nomi}': {(product.variant_turi or 'variant').lower()}ni tanlang.")
                price = _money(vnarx)
            else:
                price = _money(sotuv_narxi(product))
            if product.qadam and product.qadam > 1 and item.soni < product.qadam:
                raise HTTPException(400, f"'{product.nomi}' kamida {product.qadam} {product.birlik or 'dona'} sotiladi.")
            total += price * item.soni
            # asl_narx — chegirmalarsiz narx: xaridor qancha tejaganini ko'rsin.
            asl = next((float(v.get("narx") or 0) for v in (product.variantlar or []) if v.get("nomi") == item.variant), None) \
                if product.variantlar else float(product.narxi)
            qator = {"product_id": product.id, "nomi": product.nomi, "narxi": float(price), "soni": item.soni,
                     "asl_narx": asl if asl is not None else float(price), "rasm_url": product.rasm_url}
            # Sotuvchi aniq nima tayyorlashini bilsin: tanlangan o'lcham, rang, variant va birlik.
            for k in ("olcham", "rang", "variant"):
                if getattr(item, k):
                    qator[k] = getattr(item, k).strip()
            if product.birlik:
                qator["birlik"] = product.birlik
            product_json.append(qator)

        if payload.promo_kod:
            promo = db.scalar(select(PromoCode).where(PromoCode.store_id == store_id,
                                                       PromoCode.kod == payload.promo_kod.strip()))
            if promo and (promo.muddat is None or _as_aware(promo.muddat) >= _now()):
                oldin = total
                total = (total * _money(100 - promo.chegirma_foizi) / _money(100)).quantize(Decimal("0.01"))
                promo.ishlatilish_soni += 1
                promo_info = (promo.kod, promo.chegirma_foizi, oldin - total)

        delivery_type = payload.yetkazish_turi
        pickup_point_id = None
        delivery = Decimal("0")
        zone = None
        rejim = "ozi"
        if store.turi == "kafe":
            if not store.ochiq:
                raise HTTPException(400, "Kafe hozir yopiq.")
            # Cafes require full prepayment and have no delivery schedule selection.
            delivery_type = "pickup"
            oldindan, qoldiq = total, Decimal("0")
        elif delivery_type == "kuryer" and not yetkazish_bor:
            raise HTTPException(400, "Hozircha yetkazib berish yo'q — buyurtmani olib ketish punktidan olasiz.")
        elif delivery_type == "pickup":
            if store.tarif_turi == "lite":
                pp = db.get(PickupPoint, payload.pickup_point_id) if payload.pickup_point_id else None
                if pp is None or pp.store_id != store_id or not pp.rasm_url or pp.lokatsiya_lat is None or pp.lokatsiya_lng is None:
                    raise HTTPException(400, f"«{store.nomi}» uchun olib ketish punktini tanlang."
                                        if _punktlar_bor(db, store_id) else
                                        f"«{store.nomi}» hali olib ketish punktini qo'shmagan — hozircha buyurtma berib bo'lmaydi.")
            elif payload.pickup_point_id:
                pp = db.get(PickupPoint, payload.pickup_point_id)
                if pp is None or pp.store_id != store_id:
                    raise HTTPException(400, "Olib ketish punkti noto'g'ri.")
            pickup_point_id = payload.pickup_point_id
            oldindan, qoldiq = total, Decimal("0")
        else:
            rejim = "platforma" if _faqat_platforma(db) else (store.yetkazish_rejimi or "ozi")
            if payload.hudud_id is not None:
                zone = db.get(YetkazishHudud, payload.hudud_id)
                valid = zone is not None and zone.faol and (
                    zone.store_id is None if rejim == "platforma" else zone.store_id == store_id)
                if not valid:
                    raise HTTPException(400, "Yetkazish hududi noto'g'ri.")
            elif rejim == "platforma" or db.scalar(select(YetkazishHudud.id).where(
                    YetkazishHudud.store_id == store_id, YetkazishHudud.faol.is_(True)).limit(1)) is not None:
                raise HTTPException(400, "Yetkazish hududini tanlang.")
            delivery = _money(zone.narx) if zone else _money(store.kuryer_narxi)
            oldindan = (total * Decimal("0.5") + delivery).quantize(Decimal("0.01"))
            qoldiq = (total - total * Decimal("0.5")).quantize(Decimal("0.01"))

        order = Order(store_id=store_id, user_id=user.id, mahsulotlar=product_json,
                      promo_kod=promo_info[0] if promo_info else None, promo_foiz=promo_info[1] if promo_info else None,
                      promo_summa=float(promo_info[2]) if promo_info else None,
                      jami_narx=float(total), holat="tolov_kutilmoqda", kod=_new_order_code(db),
                      yetkazish_turi=delivery_type,
                      manzil=payload.manzil.strip() if payload.manzil else None,
                      pickup_point_id=pickup_point_id, lokatsiya_lat=payload.lokatsiya_lat,
                      lokatsiya_lng=payload.lokatsiya_lng,
                      oldindan_summa=float(oldindan), qoldiq_summa=float(qoldiq),
                      yetkazish_narxi=float(delivery), tolov_holati="kutilmoqda",
                      yetkazish_rejimi=rejim, hudud_id=zone.id if zone else None,
                      hudud_nomi=zone.hudud_nomi if zone else None,
                      boshlanish_soati=zone.boshlanish_soati if zone else None)
        db.add(order)
        created.append(order)

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(409, "Buyurtma yaratishda to'qnashuv yuz berdi. Qayta urinib ko'ring.")
    for order in created:
        db.refresh(order)
    return {"buyurtmalar": [{"id": o.id, "store_id": o.store_id, "jami_narx": float(o.jami_narx),
                             "oldindan_summa": float(o.oldindan_summa), "qoldiq_summa": float(o.qoldiq_summa),
                             "holat": o.holat, "kod": ""} for o in created],
            "xabar": "To'lov cheki yuklanishi kerak. Buyurtma kodi to'lov tasdiqlangach beriladi."}


def _order_out(db: Session, o: Order, stores: dict, zones: dict, sovgalar: dict | None = None) -> dict:
    sovga = (sovgalar or {}).get(o.id) if o.tolov_holati == "tasdiqlandi" else None
    store = stores.get(o.store_id)
    zone = zones.get(o.hudud_id) if o.hudud_id else None
    vaqt = (zone.vaqt_oraligi if zone and zone.vaqt_oraligi else o.boshlanish_soati)
    return {"id": o.id, "store_id": o.store_id, "store_nomi": store.nomi if store else None,
            "jami_narx": float(o.jami_narx), "holat": o.holat,
            "kod": o.kod if o.tolov_holati == "tasdiqlandi" else "",
            "yetkazish_turi": o.yetkazish_turi, "oldindan_summa": float(o.oldindan_summa),
            "qoldiq_summa": float(o.qoldiq_summa), "qaytarilgan_summa": float(o.qaytarilgan_summa),
            "yetkazish_narxi": float(o.yetkazish_narxi or 0), "tolov_holati": o.tolov_holati,
            "tolov_turi": "50_50" if (o.yetkazish_turi == "kuryer" and float(o.qoldiq_summa or 0) > 0) else "100",
            "hudud_nomi": o.hudud_nomi, "boshlanish_soati": o.boshlanish_soati, "yetkazish_vaqti": vaqt,
            "manzil": o.manzil, "chek_rasm_url": o.chek_rasm_url,
            "mijoz_rad_etdi": o.holat == "mijoz_rad_etdi",
            "olish_joyi": olish_joyi(db, o, store),
            # 🎁 Sovg'a: nimaligi aytilmaydi — mijoz kodni do'konga ko'rsatadi.
            "sovga_kodi": sovga.kod if sovga else None, "sovga_berildi": bool(sovga and sovga.holat == "berildi"),
            "yaratilgan_vaqt": o.yaratilgan_vaqt.isoformat() if o.yaratilgan_vaqt else None,
            **narx_tafsiloti(db, o),
            "tarix": {**(o.tarix or {}), **({"tasdiqlandi": _as_aware(o.tasdiqlangan_vaqt).isoformat()}
                      if o.tasdiqlangan_vaqt and o.tolov_holati == "tasdiqlandi" and "tasdiqlandi" not in (o.tarix or {}) else {})},
            "store_tel": store.tel if store else None, "store_logotip": store.logotip if store else None}


def narx_tafsiloti(db: Session, o: Order) -> dict:
    """Xaridor uchun aniq hisob: asl narx → chegirma → promo kod → yetkazish → jami.
    Eski buyurtmalarda asl narx/rasm yozilmagan bo'lsa — mahsulotning o'zidan olinadi."""
    qatorlar, asl, tovar = [], 0.0, 0.0
    for m in (o.mahsulotlar or []):
        q = dict(m)
        if q.get("asl_narx") is None or not q.get("rasm_url"):
            p = db.get(Product, q.get("product_id")) if q.get("product_id") else None
            if p is not None and not q.get("rasm_url"):
                q["rasm_url"] = p.rasm_url
            if q.get("asl_narx") is None:
                # Eski buyurtma: asl narx yozilmagan — variantsiz tovarda mahsulotning asl narxidan olamiz.
                asl_p = float(p.narxi) if p is not None and not q.get("variant") else 0.0
                q["asl_narx"] = max(asl_p, float(q.get("narxi") or 0))
        soni = int(q.get("soni") or 0)
        asl += float(q.get("asl_narx") or 0) * soni
        tovar += float(q.get("narxi") or 0) * soni
        qatorlar.append(q)
    promo = float(o.promo_summa or 0)
    promo_foiz = o.promo_foiz
    if o.promo_summa is None and tovar - float(o.jami_narx or 0) > 0.5:
        # Eski buyurtma: promo yozilmagan, lekin jami tovarlardan kam — farq promo kod chegirmasi.
        promo = tovar - float(o.jami_narx)
        promo_foiz = round(promo / tovar * 100) if tovar else None
    return {"mahsulotlar": qatorlar, "asl_summa": round(asl, 2), "tovar_summa": round(tovar, 2),
            "chegirma_summa": round(max(0.0, asl - tovar), 2), "promo_summa": round(promo, 2),
            "promo_kod": o.promo_kod, "promo_foiz": promo_foiz}


@router.get("/orders")
def my_orders(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    orders = db.scalars(select(Order).where(Order.user_id == user.id).order_by(Order.yaratilgan_vaqt.desc())).all()
    stores = {s.id: s for s in db.scalars(select(Store).where(Store.id.in_({o.store_id for o in orders}))).all()} if orders else {}
    zone_ids = {o.hudud_id for o in orders if o.hudud_id}
    zones = {z.id: z for z in db.scalars(select(YetkazishHudud).where(YetkazishHudud.id.in_(zone_ids))).all()} if zone_ids else {}
    from .aksiya import sovga_kodlari
    sovgalar = sovga_kodlari(db, [o.id for o in orders])
    return [_order_out(db, o, stores, zones, sovgalar) for o in orders]


FINISHED_ORDER_STATES = ("topshirildi", "bekor_qilindi", "mijoz_rad_etdi")


@router.delete("/orders/{order_id}")
def delete_order(order_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """The buyer removes a finished order from their own history."""
    from ..models import Shikoyat
    order = db.get(Order, order_id)
    if order is None or order.user_id != user.id:
        raise HTTPException(404, "Buyurtma topilmadi.")
    if order.holat not in FINISHED_ORDER_STATES:
        raise HTTPException(400, "Faqat yakunlangan buyurtmani o'chirish mumkin.")
    if db.scalar(select(Shikoyat.id).where(Shikoyat.order_id == order.id).limit(1)) is not None:
        raise HTTPException(400, "Shikoyat yuborilgan buyurtmani o'chirib bo'lmaydi.")
    db.delete(order)
    db.commit()
    return {"ochirildi": True}


@router.post("/orders/{order_id}/chek")
async def order_receipt(order_id: int, chek: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    order = db.get(Order, order_id)
    if order is None or order.user_id != user.id:
        raise HTTPException(404, "Buyurtma topilmadi.")
    if order.tolov_holati == "tasdiqlandi":
        raise HTTPException(400, "To'lov allaqachon tasdiqlangan.")
    raw = await chek.read()
    if not raw:
        raise HTTPException(400, "Chek bo'sh.")
    if len(raw) > 8 * 1024 * 1024:
        raise HTTPException(413, "Chek rasmi 8 MB dan oshmasin.")
    mime = (chek.content_type or "image/jpeg").lower()
    if not mime.startswith("image/"):
        raise HTTPException(400, "Faqat rasm yuklash mumkin.")
    media = Media(mime=mime, data=raw, yuklagan_user_id=user.id, maxfiy=False)
    db.add(media); db.flush()
    result = ai.analyze_receipt(raw, mime, float(order.oldindan_summa))
    order.chek_rasm_url = f"/media/db/{media.id}"
    order.ai_ochigan_summa = result.get("summa")
    order.ai_xulosasi = result.get("xulosa")
    db.commit()
    # Zanjir: sotuvchi chekni darhol ko'rsin, aks holda buyurtma «to'lov kutilmoqda»da osilib qoladi.
    push_store_admins(db, db.get(Store, order.store_id), "💳 To'lov cheki keldi",
                      f"#{order.id} buyurtma — chekni tekshirib, to'lovni tasdiqlang.",
                      {"type": "store_orders", "store_id": order.store_id, "order_id": order.id})
    return {"ok": True, "tolov_holati": order.tolov_holati, "ai_xulosasi": order.ai_xulosasi}


@router.get("/orders/{order_id}/tolov-usullari")
def order_payment_methods(order_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Where the buyer must pay: the seller's own cards/QR codes (only for the order owner)."""
    order = db.get(Order, order_id)
    if order is None or order.user_id != user.id:
        raise HTTPException(404, "Buyurtma topilmadi.")
    store = db.get(Store, order.store_id)
    return {"oldindan_summa": float(order.oldindan_summa), "tolov_usullari": (store.tolov_usullari if store else None) or []}
