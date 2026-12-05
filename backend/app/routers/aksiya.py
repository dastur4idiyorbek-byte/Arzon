"""🎁 Sovg'a aksiyasi — sotuvchi paneli va super-admin ogohlantirishlari."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Aksiya, AksiyaKod, Store, User, _now
from ..security import check_store_access, require_admin, require_super_admin
from ..services.qr import kodni_ajrat
from ..services.aksiya import faol_aksiya, kutilayotgan_soni, navbatlar, yangi_kod

router = APIRouter(prefix="/api", tags=["aksiya"])

KOD_MAX = 50
ORALIQ_MAX = 1000


class AksiyaBody(BaseModel):
    kodlar_soni: int = Field(ge=1, le=KOD_MAX)
    oraliq: int = Field(ge=1, le=ORALIQ_MAX)  # har kod nechta xarid ichidan biriga chiqadi


class EslatmaBody(BaseModel):
    eslatma: str | None = Field(default=None, max_length=255)


class TekshirBody(BaseModel):
    kod: str = Field(min_length=1, max_length=64)


def _kod_out(db: Session, k: AksiyaKod) -> dict:
    mijoz = db.get(User, k.user_id) if k.user_id else None
    # `navbat` (nechanchi xaridda chiqishi) hech kimga ko'rsatilmaydi — aks holda tasodif buziladi.
    return {"id": k.id, "kod": k.kod, "holat": k.holat, "eslatma": k.eslatma, "order_id": k.order_id,
            "mijoz_ism": (mijoz.ism if mijoz else None),
            "chiqqan_vaqt": k.chiqqan_vaqt.isoformat() if k.chiqqan_vaqt else None,
            "berilgan_vaqt": k.berilgan_vaqt.isoformat() if k.berilgan_vaqt else None}


def _aksiya_out(db: Session, a: Aksiya) -> dict:
    kodlar = db.scalars(select(AksiyaKod).where(AksiyaKod.aksiya_id == a.id).order_by(AksiyaKod.id)).all()
    son = {h: sum(1 for k in kodlar if k.holat == h) for h in ("kutilmoqda", "chiqdi", "berildi", "bekor")}
    return {"id": a.id, "turi": a.turi, "holat": a.holat, "kodlar_soni": a.kodlar_soni, "oraliq": a.oraliq,
            "jami_xarid": a.jami_xarid, "hisoblagich": a.hisoblagich or 0, "soni": son,
            "ogohlantirishlar": a.ogohlantirishlar or [],
            "yaratilgan_vaqt": a.yaratilgan_vaqt.isoformat() if a.yaratilgan_vaqt else None,
            "tugagan_vaqt": a.tugagan_vaqt.isoformat() if a.tugagan_vaqt else None,
            "kodlar": [_kod_out(db, k) for k in kodlar]}


def _tugat(db: Session, a: Aksiya) -> None:
    a.holat = "tugadi"
    a.tugagan_vaqt = _now()
    for k in db.scalars(select(AksiyaKod).where(AksiyaKod.aksiya_id == a.id, AksiyaKod.holat == "kutilmoqda")).all():
        k.holat = "bekor"


def _kod_va_ruxsat(db: Session, kod_id: int, admin_id: int) -> AksiyaKod:
    k = db.get(AksiyaKod, kod_id)
    if k is None:
        raise HTTPException(404, "Kod topilmadi.")
    check_store_access(admin_id, k.store_id, db)
    return k


@router.get("/admin/stores/{store_id}/aksiya")
def get_aksiya(store_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    check_store_access(admin_id, store_id, db)
    faol = faol_aksiya(db, store_id)
    tarix = db.scalars(select(Aksiya).where(Aksiya.store_id == store_id, Aksiya.holat != "faol")
                       .order_by(Aksiya.id.desc()).limit(5)).all()
    return {"faol": _aksiya_out(db, faol) if faol else None, "tarix": [_aksiya_out(db, a) for a in tarix]}


@router.post("/admin/stores/{store_id}/aksiya")
def create_aksiya(store_id: int, body: AksiyaBody, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    store = check_store_access(admin_id, store_id, db)
    if store.holat != "faol":
        raise HTTPException(403, "Do'kon faol emas.")
    eski = faol_aksiya(db, store_id)
    if eski is not None:
        if kutilayotgan_soni(db, eski) > 0:
            raise HTTPException(400, "Avvalgi aksiya hali tugamagan. Avval uni yakunlang.")
        _tugat(db, eski)  # hamma kodlar tarqatilgan — avtomatik yopiladi
    aksiya = Aksiya(store_id=store_id, kodlar_soni=body.kodlar_soni, oraliq=body.oraliq,
                    jami_xarid=body.kodlar_soni * body.oraliq, hisoblagich=0, ogohlantirishlar=[])
    db.add(aksiya)
    db.flush()
    band: set[str] = set()
    for navbat in navbatlar(body.kodlar_soni, body.oraliq):
        db.add(AksiyaKod(aksiya_id=aksiya.id, store_id=store_id, kod=yangi_kod(db, band), navbat=navbat))
    db.commit()
    return _aksiya_out(db, aksiya)


@router.post("/admin/aksiya/{aksiya_id}/tugatish")
def end_aksiya(aksiya_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    a = db.get(Aksiya, aksiya_id)
    if a is None:
        raise HTTPException(404, "Aksiya topilmadi.")
    check_store_access(admin_id, a.store_id, db)
    if a.holat == "faol":
        _tugat(db, a)
        db.commit()
    return _aksiya_out(db, a)


@router.patch("/admin/aksiya-kod/{kod_id}")
def set_note(kod_id: int, body: EslatmaBody, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    k = _kod_va_ruxsat(db, kod_id, admin_id)
    k.eslatma = (body.eslatma or "").strip() or None
    db.commit()
    return _kod_out(db, k)


@router.post("/admin/stores/{store_id}/aksiya/tekshir")
def check_gift_code(store_id: int, body: TekshirBody, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    """Mijoz kodni ko'rsatdi — sotuvchi tekshiradi: haqiqiy, kimga chiqqan, allaqachon berilganmi."""
    check_store_access(admin_id, store_id, db)
    k = db.scalar(select(AksiyaKod).where(AksiyaKod.store_id == store_id, AksiyaKod.kod == kodni_ajrat(body.kod)))
    if k is None:
        raise HTTPException(404, "Bunday aksiya kodi bu do'konda yo'q.")
    if k.holat in ("kutilmoqda", "bekor"):
        raise HTTPException(400, "Bu kod hali hech kimga chiqmagan — sovg'a berilmaydi.")
    return _kod_out(db, k)


@router.post("/admin/aksiya-kod/{kod_id}/berildi")
def mark_given(kod_id: int, admin_id: int = Depends(require_admin), db: Session = Depends(get_db)):
    k = _kod_va_ruxsat(db, kod_id, admin_id)
    if k.holat == "berildi":
        raise HTTPException(400, "Bu sovg'a allaqachon berilgan.")
    if k.holat != "chiqdi":
        raise HTTPException(400, "Bu kod hali mijozga chiqmagan.")
    k.holat = "berildi"
    k.berilgan_vaqt = _now()
    db.commit()
    return _kod_out(db, k)


@router.get("/super-admin/aksiya-ogohlantirishlari")
def aksiya_warnings(db: Session = Depends(get_db), _: User = Depends(require_super_admin)):
    out = []
    for a in db.scalars(select(Aksiya).order_by(Aksiya.id.desc()).limit(300)).all():
        if not a.ogohlantirishlar:
            continue
        store = db.get(Store, a.store_id)
        out.append({"aksiya_id": a.id, "store_id": a.store_id, "store_nomi": store.nomi if store else None,
                    "holat": a.holat, "ogohlantirishlar": a.ogohlantirishlar})
    return out


def sovga_kodlari(db: Session, order_ids: list[int]) -> dict[int, AksiyaKod]:
    if not order_ids:
        return {}
    return {k.order_id: k for k in db.scalars(select(AksiyaKod).where(AksiyaKod.order_id.in_(order_ids),
                                                                      AksiyaKod.holat.in_(("chiqdi", "berildi")))).all()}
