"""ARZON 2.0 SQLAlchemy models (native-user identity, subscription commerce)."""
from datetime import datetime, timezone
from sqlalchemy import event, JSON, BigInteger, Boolean, DateTime, ForeignKey, Integer, LargeBinary, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .database import Base


def _now():
    return datetime.now(timezone.utc)


def _as_aware(value):
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)  # ARZON ID
    ism: Mapped[str | None] = mapped_column(String(255), nullable=True)
    tel: Mapped[str | None] = mapped_column(String(32), nullable=True)
    # True — raqamni Telegram o'zi tasdiqlagan (bot orqali "Raqamni ulashish"). Qo'lda o'zgartirilsa — False.
    tel_tasdiqlangan: Mapped[bool] = mapped_column(Boolean, default=False)
    # Profil rasmi (/api/media dan yuklangan URL).
    rasm_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    parol_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    apple_sub: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    parol_reset_token: Mapped[str | None] = mapped_column(String(255), nullable=True)
    parol_reset_muddat: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_kuryer: Mapped[bool] = mapped_column(Boolean, default=False)
    instagram_id: Mapped[str | None] = mapped_column(String(128), unique=True, index=True, nullable=True)
    telegram_id: Mapped[int | None] = mapped_column(BigInteger, unique=True, index=True, nullable=True)
    telegram_username: Mapped[str | None] = mapped_column(String(64), nullable=True)
    expo_push_token: Mapped[str | None] = mapped_column(String(255), nullable=True)
    yaratilgan_vaqt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Media(Base):
    __tablename__ = "media"
    id: Mapped[int] = mapped_column(primary_key=True)
    mime: Mapped[str] = mapped_column(String(64), default="image/jpeg")
    data: Mapped[bytes] = mapped_column(LargeBinary)
    yuklagan_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    maxfiy: Mapped[bool] = mapped_column(Boolean, default=False)
    yaratilgan_vaqt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class ObunaTarif(Base):
    __tablename__ = "obuna_tariflari"
    id: Mapped[int] = mapped_column(primary_key=True)
    turi: Mapped[str] = mapped_column(String(10), index=True)  # lite|pro|kafe
    nomi: Mapped[str] = mapped_column(String(100))
    mahsulot_limiti: Mapped[int | None] = mapped_column(Integer, nullable=True)
    oylik_narx: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    faol: Mapped[bool] = mapped_column(Boolean, default=True)
    # Super-admin yozadigan qisqa tavsif: «Sotuvchi bo'lish»da tarif tanlashdan oldin ko'rsatiladi.
    tavsif: Mapped[str | None] = mapped_column(Text, nullable=True)


class SotuvchiSorovi(Base):
    __tablename__ = "sotuvchi_sorovlari"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    sorov_turi: Mapped[str] = mapped_column(String(20), default="yangi")
    tarif_id: Mapped[int | None] = mapped_column(ForeignKey("obuna_tariflari.id", ondelete="SET NULL"), nullable=True)
    tarif_turi: Mapped[str] = mapped_column(String(10), default="lite")
    dokon_turi: Mapped[str] = mapped_column(String(10), default="magazin")
    fish: Mapped[str] = mapped_column(String(255))
    tel: Mapped[str] = mapped_column(String(32))
    dokon_nomi: Mapped[str] = mapped_column(String(255))
    manzil: Mapped[str | None] = mapped_column(String(512), nullable=True)
    ish_vaqti: Mapped[str | None] = mapped_column(String(255), nullable=True)
    dokon_rasm_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    logotip_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    boshqaruvchi_ismi: Mapped[str | None] = mapped_column(String(255), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    lokatsiya_lat: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    lokatsiya_lng: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    pasport_oldi_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    pasport_orqa_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    selfi_pasport_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    chek_rasm_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_ochigan_summa: Mapped[float | None] = mapped_column(Numeric(14, 2), nullable=True)
    ai_xulosasi: Mapped[str | None] = mapped_column(String(32), nullable=True)
    holat: Mapped[str] = mapped_column(String(20), default="kutilmoqda", index=True)
    yaratilgan_vaqt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Store(Base):
    __tablename__ = "stores"
    id: Mapped[int] = mapped_column(primary_key=True)
    nomi: Mapped[str] = mapped_column(String(255))
    turi: Mapped[str] = mapped_column(String(10), default="magazin")
    tarif_turi: Mapped[str] = mapped_column(String(10), default="lite")
    # `logo` — tarixiy nom: aslida do'konning 1:1 RASMI (ariza va profil shunday to'ldiradi).
    logo: Mapped[str | None] = mapped_column(String(512), nullable=True)
    # Do'kon rasmlari (6 tagacha) — birinchisi asosiy va doim `logo` bilan bir xil.
    rasmlar: Mapped[list | None] = mapped_column(JSON, nullable=True)
    # Oxirgi «qaynoq chegirma» xabari xaridorlarga qachon yuborilgan (spam bo'lmasin: sutkada bir marta).
    qaynoq_xabar_vaqti: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Dumaloq LOGOTIP — magazin sahifasida rasm burchagida chiqadi.
    logotip: Mapped[str | None] = mapped_column(String(512), nullable=True)
    boshqaruvchi_ismi: Mapped[str | None] = mapped_column(String(255), nullable=True)
    manzil: Mapped[str | None] = mapped_column(String(512), nullable=True)
    tel: Mapped[str | None] = mapped_column(String(32), nullable=True)
    ish_vaqti: Mapped[str | None] = mapped_column(String(255), nullable=True)
    lokatsiya_lat: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    lokatsiya_lng: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    ochiq: Mapped[bool] = mapped_column(Boolean, default=True)
    tayyorlanish_vaqti: Mapped[int | None] = mapped_column(Integer, nullable=True)
    yetkazish_rejimi: Mapped[str] = mapped_column(String(20), default="ozi")
    kuryer_narxi: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    admin_ids: Mapped[list] = mapped_column(JSON, default=list)  # User.id values
    tolov_usullari: Mapped[list] = mapped_column(JSON, default=list)
    pasport_oldi_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    pasport_orqa_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    selfi_pasport_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    holat: Mapped[str] = mapped_column(String(30), default="faol", index=True)
    mahsulot_limiti: Mapped[int | None] = mapped_column(Integer, nullable=True)
    arenda_muddati_tugashi: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    obuna_muddati_tugashi: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    products: Mapped[list["Product"]] = relationship(back_populates="store", cascade="all, delete-orphan")


class Product(Base):
    __tablename__ = "products"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), index=True)
    nomi: Mapped[str] = mapped_column(String(255))
    narxi: Mapped[float] = mapped_column(Numeric(12, 2))
    kategoriya: Mapped[str | None] = mapped_column(String(100), nullable=True)
    holat_turi: Mapped[str] = mapped_column(String(20), default="yangi")
    holat_izohi: Mapped[str | None] = mapped_column(Text, nullable=True)
    porsiya: Mapped[str | None] = mapped_column(String(100), nullable=True)
    tayyorlanish_daq: Mapped[int | None] = mapped_column(Integer, nullable=True)
    stop_list: Mapped[bool] = mapped_column(Boolean, default=False)
    olcham: Mapped[str | None] = mapped_column(String(64), nullable=True)
    rang: Mapped[str | None] = mapped_column(String(64), nullable=True)
    rasm_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    rasm_urls: Mapped[list | None] = mapped_column(JSON, nullable=True)
    rasm_nisbati: Mapped[str | None] = mapped_column(String(8), default="1:1", nullable=True)
    # O'lchov birligi: narx va ombordagi miqdor shu birlikda (dona, kg, g, l, ml, m, sm, juft, quti, paket...).
    birlik: Mapped[str | None] = mapped_column(String(16), nullable=True)
    # Xaridor har safar kamida/qadami shuncha birlik oladi (masalan 100 g, 10 ml). Bo'sh = 1.
    qadam: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Har xil narxli variantlar: [{"nomi": "50 ml", "narx": 4000}] — «variant_turi» sarlavhasi bilan (Hajmi, Og'irligi...).
    variant_turi: Mapped[str | None] = mapped_column(String(32), nullable=True)
    variantlar: Mapped[list | None] = mapped_column(JSON, nullable=True)
    korinish: Mapped[str | None] = mapped_column(String(16), nullable=True)  # ommaviy | mahfiy
    tavsif: Mapped[str | None] = mapped_column(Text, nullable=True)
    skidka_foizi: Mapped[int] = mapped_column(Integer, default=0)
    yakuniy_narx: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    skidka_muddati: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    miqdor: Mapped[int | None] = mapped_column(Integer, nullable=True)
    yaratilgan_vaqt: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=_now, nullable=True)
    # 🔥 Qaynoq chegirma: oddiy chegirmaga QO'SHIMCHA, qisqa muddatli (tez sotish uchun).
    qaynoq_foizi: Mapped[int] = mapped_column(Integer, default=0)
    qaynoq_tugash: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    store: Mapped["Store"] = relationship(back_populates="products")


def dokon_rasmlari(store: "Store") -> list[str]:
    """Do'kon rasmlari; eski do'konlarda faqat `logo` bo'lsa — o'sha bitta rasm."""
    rasmlar = [r for r in (store.rasmlar or []) if r]
    return rasmlar or ([store.logo] if store.logo else [])


def skidka_faol(product: "Product", hozir: datetime | None = None) -> bool:
    """Chegirma hozir amal qiladimi: foiz bor va muddati (bo'lsa) hali o'tmagan."""
    if not product.skidka_foizi or product.skidka_foizi <= 0:
        return False
    muddat = _as_aware(product.skidka_muddati)
    return muddat is None or muddat > (hozir or _now())


def qaynoq_faol(product: "Product", hozir: datetime | None = None) -> bool:
    muddat = _as_aware(product.qaynoq_tugash)
    return bool(product.qaynoq_foizi and product.qaynoq_foizi > 0 and muddat and muddat > (hozir or _now()))


def sotuv_narxi(product: "Product", hozir: datetime | None = None) -> float:
    """Xaridor to'laydigan narx: asl narx → oddiy chegirma (muddati o'tmagan bo'lsa) → qaynoq chegirma (ustidan)."""
    narx = float(product.narxi)
    if skidka_faol(product, hozir) and product.yakuniy_narx is not None:
        narx = float(product.yakuniy_narx)
    if qaynoq_faol(product, hozir):
        narx = round(narx * (100 - product.qaynoq_foizi) / 100, 2)
    return narx


def variant_narxi(product: "Product", variant: str | None, hozir: datetime | None = None) -> float | None:
    """Tanlangan variant narxi, mahsulotdagi chegirmalar (oddiy + qaynoq) shu variantga ham tushadi.
    Variant topilmasa None."""
    if not variant:
        return None
    v = next((x for x in (product.variantlar or []) if str(x.get("nomi", "")).strip() == variant.strip()), None)
    if v is None:
        return None
    asl = float(v.get("narx") or 0)
    narx = float(product.narxi)
    koef = sotuv_narxi(product, hozir) / narx if narx > 0 else 1.0
    return round(asl * koef, 2)


def umumiy_foiz(product: "Product", hozir: datetime | None = None) -> int:
    """Asl narxdan jami necha foiz arzon (oddiy + qaynoq chegirma birga)."""
    narx = float(product.narxi)
    return int(round((1 - sotuv_narxi(product, hozir) / narx) * 100)) if narx > 0 else 0


class Sharh(Base):
    """Tovar haqida fikr: faqat ro'yxatdan o'tgan foydalanuvchi, bitta tovarga bitta fikr (tahrirlanadi)."""
    __tablename__ = "tovar_sharhlari"
    __table_args__ = (UniqueConstraint("product_id", "user_id", name="uq_sharh_tovar_user"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    baho: Mapped[int] = mapped_column(Integer)
    matn: Mapped[str | None] = mapped_column(Text, nullable=True)
    yaratilgan_vaqt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    mahsulotlar: Mapped[list] = mapped_column(JSON)
    jami_narx: Mapped[float] = mapped_column(Numeric(12, 2))
    holat: Mapped[str] = mapped_column(String(30), default="yangi", index=True)
    kod: Mapped[str] = mapped_column(String(6), unique=True, index=True)
    yaratilgan_vaqt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    yetkazish_turi: Mapped[str] = mapped_column(String(20), default="kuryer")
    manzil: Mapped[str | None] = mapped_column(String(512), nullable=True)
    kuryer_tel: Mapped[str | None] = mapped_column(String(32), nullable=True)
    pickup_point_id: Mapped[int | None] = mapped_column(ForeignKey("pickup_points.id", ondelete="SET NULL"), nullable=True)
    yetkazish_narxi: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    lokatsiya_lat: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    lokatsiya_lng: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    oldindan_summa: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    qoldiq_summa: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    qaytarilgan_summa: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    tolov_holati: Mapped[str] = mapped_column(String(20), default="kutilmoqda")
    chek_rasm_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    ai_ochigan_summa: Mapped[float | None] = mapped_column(Numeric(14, 2), nullable=True)
    ai_xulosasi: Mapped[str | None] = mapped_column(String(32), nullable=True)
    tasdiqlangan_vaqt: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    kuryer_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    yetkazish_rejimi: Mapped[str] = mapped_column(String(20), default="ozi")  # ozi|platforma
    hudud_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    hudud_nomi: Mapped[str | None] = mapped_column(String(255), nullable=True)
    boshlanish_soati: Mapped[str | None] = mapped_column(String(10), nullable=True)
    # Promo kod: qaysi kod, necha foiz va qancha so'm kamaydi (xaridor narx tafsilotini ko'rsin).
    promo_kod: Mapped[str | None] = mapped_column(String(32), nullable=True)
    promo_foiz: Mapped[int | None] = mapped_column(Integer, nullable=True)
    promo_summa: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    # Holatlar tarixi {holat: ISO vaqt} — xaridordagi «buyurtma yo'li» diagrammasi uchun. Avtomatik yoziladi.
    tarix: Mapped[dict | None] = mapped_column(JSON, nullable=True)


@event.listens_for(Order.holat, "set")
def _holat_tarixi(target: "Order", value, oldvalue, initiator):
    if value and value != oldvalue:
        target.tarix = {**(target.tarix or {}), value: _now().isoformat()}


class PromoCode(Base):
    __tablename__ = "promo_codes"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), index=True)
    kod: Mapped[str] = mapped_column(String(32), index=True)
    chegirma_foizi: Mapped[int] = mapped_column(Integer)
    muddat: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ishlatilish_soni: Mapped[int] = mapped_column(Integer, default=0)


class PickupPoint(Base):
    __tablename__ = "pickup_points"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), index=True)
    nomi: Mapped[str] = mapped_column(String(255))
    manzil: Mapped[str] = mapped_column(String(512))
    ish_vaqti: Mapped[str | None] = mapped_column(String(255), nullable=True)
    rasm_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    lokatsiya_lat: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    lokatsiya_lng: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    google_maps_link: Mapped[str | None] = mapped_column(Text, nullable=True)
    holat: Mapped[str] = mapped_column(String(10), default="faol")


class YetkazishHudud(Base):
    __tablename__ = "yetkazish_hududlari"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int | None] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), nullable=True, index=True)
    hudud_nomi: Mapped[str] = mapped_column(String(255))
    vaqt_oraligi: Mapped[str | None] = mapped_column(String(100), nullable=True)
    boshlanish_soati: Mapped[str | None] = mapped_column(String(10), nullable=True)
    narx: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    faol: Mapped[bool] = mapped_column(Boolean, default=True)


class PlatformaSozlama(Base):
    __tablename__ = "platforma_sozlamalari"
    id: Mapped[int] = mapped_column(primary_key=True)
    faqat_platforma_kuryeri: Mapped[bool] = mapped_column(Boolean, default=False)
    # Yetkazib berish (kuryer). Boshlanishida o'chiq — faqat punktdan olib ketish; vaqti kelganda super-admin yoqadi.
    yetkazish_yoqilgan: Mapped[bool | None] = mapped_column(Boolean, default=False, nullable=True)


class Shikoyat(Base):
    __tablename__ = "shikoyatlar"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), index=True)
    matn: Mapped[str] = mapped_column(Text)
    rasm_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    holat: Mapped[str] = mapped_column(String(20), default="yangi")
    admin_javobi: Mapped[str | None] = mapped_column(Text, nullable=True)
    yaratilgan_vaqt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class SotuvchiTolovUsuli(Base):
    __tablename__ = "sotuvchi_tolov_usullari"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), index=True)
    turi: Mapped[str] = mapped_column(String(20))
    nomi: Mapped[str] = mapped_column(String(100))
    qiymat: Mapped[str | None] = mapped_column(Text, nullable=True)
    egasi: Mapped[str | None] = mapped_column(String(255), nullable=True)
    qr_rasm_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    faol: Mapped[bool] = mapped_column(Boolean, default=True)


class PlatformaTolovUsuli(Base):
    __tablename__ = "platforma_tolov_usullari"
    id: Mapped[int] = mapped_column(primary_key=True)
    turi: Mapped[str] = mapped_column(String(20))
    nomi: Mapped[str] = mapped_column(String(100))
    qiymat: Mapped[str | None] = mapped_column(Text, nullable=True)
    egasi: Mapped[str | None] = mapped_column(String(255), nullable=True)
    qr_rasm_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    faol: Mapped[bool] = mapped_column(Boolean, default=True)
    tartib_raqami: Mapped[int] = mapped_column(Integer, default=0)


class TelegramLogin(Base):
    """One-time login session confirmed through the ARZON Telegram bot."""
    __tablename__ = "telegram_loginlar"
    id: Mapped[int] = mapped_column(primary_key=True)
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    holat: Mapped[str] = mapped_column(String(20), default="kutilmoqda")  # kutilmoqda|tasdiqlandi|ishlatildi
    telegram_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    ism: Mapped[str | None] = mapped_column(String(255), nullable=True)
    username: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # Telegram tasdiqlagan telefon raqami (kontakt ulashilganda).
    tel: Mapped[str | None] = mapped_column(String(32), nullable=True)
    # To'ldirilgan bo'lsa — bu kirish emas, MAVJUD hisobga Telegramni ulash so'rovi.
    user_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    yaratilgan_vaqt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    # Natija eslab qolinadi: ilova javobni yo'qotsa (Android orqa fonda so'rovni uzadi), qayta so'raganda
    # o'sha natija yana beriladi — «havola eskirgan» xatosi chiqmaydi.
    natija: Mapped[str | None] = mapped_column(String(20), nullable=True)  # tasdiqlandi|boshqa_hisob
    natija_user_id: Mapped[int | None] = mapped_column(Integer, nullable=True)


class Aksiya(Base):
    """🎁 Sovg'a aksiyasi: sotuvchi 6 belgili kodlar oladi va ularni sovg'a qiladigan narsalariga yopishtiradi.

    Har bir kod `oraliq` ta xarid ichidan bittasiga TASODIFIY chiqadi (kodlar tartib bilan emas, aralash chiqadi).
    Jami: `kodlar_soni × oraliq` ta xarid. Sovg'a nimaligi mijozga aytilmaydi — kodni do'konga ko'rsatadi.
    Qo'shimcha to'lov yo'q: aksiya davomida narx oshirilsa yoki chegirma olib tashlansa — ogohlantirish yoziladi.
    """
    __tablename__ = "aksiyalar"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), index=True)
    turi: Mapped[str] = mapped_column(String(20), default="sovga")
    holat: Mapped[str] = mapped_column(String(20), default="faol", index=True)  # faol|tugadi
    kodlar_soni: Mapped[int] = mapped_column(Integer)
    oraliq: Mapped[int] = mapped_column(Integer)        # har kod nechta xarid ichidan biriga chiqadi
    jami_xarid: Mapped[int] = mapped_column(Integer)    # kodlar_soni × oraliq (qaytgan kodlar uchun oshishi mumkin)
    hisoblagich: Mapped[int] = mapped_column(Integer, default=0)  # aksiyaga sanalgan xaridlar soni
    ogohlantirishlar: Mapped[list] = mapped_column(JSON, default=list)
    yaratilgan_vaqt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    tugagan_vaqt: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class AksiyaKod(Base):
    __tablename__ = "aksiya_kodlari"
    id: Mapped[int] = mapped_column(primary_key=True)
    aksiya_id: Mapped[int] = mapped_column(ForeignKey("aksiyalar.id", ondelete="CASCADE"), index=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), index=True)
    kod: Mapped[str] = mapped_column(String(6), unique=True, index=True)
    navbat: Mapped[int] = mapped_column(Integer)  # nechanchi xaridda chiqadi (sir: sotuvchiga ham ko'rsatilmaydi)
    holat: Mapped[str] = mapped_column(String(20), default="kutilmoqda")  # kutilmoqda|chiqdi|berildi|bekor
    eslatma: Mapped[str | None] = mapped_column(String(255), nullable=True)  # faqat sotuvchiga: «quloqchin»
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id", ondelete="SET NULL"), nullable=True, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    chiqqan_vaqt: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    berilgan_vaqt: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PushToken(Base):
    """Bitta hisob — bir nechta qurilma: har qurilmaning o'z Expo push tokeni (hammasiga bildirishnoma boradi)."""
    __tablename__ = "push_tokenlar"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    yangilangan: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
