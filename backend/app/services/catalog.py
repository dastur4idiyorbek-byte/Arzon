"""Katalog uchun hisoblar: reyting, nechta sotilgani va «Tavsiya» tartibi.

Qaysi tovar birinchi ko'rinadi? Faqat yulduzcha bo'yicha emas — aks holda bitta 5★ fikri bor yangi tovar
yuzlab 4.8★ fikrli tovardan oldinga chiqib ketadi. Shuning uchun ball bir nechta narsadan yig'iladi:
  • reyting — fikrlar soniga qarab «tortilgan» (Bayes o'rtachasi): kam fikrli tovar o'rtachaga yaqin turadi;
  • qancha sotilgani (haqiqiy xaridorlar ishonchi);
  • amaldagi chegirma va ayniqsa 🔥 qaynoq chegirma;
  • yangi qo'shilgan tovar (birinchi 14 kun) — yangi sotuvchilar ham ko'rinsin;
  • Pro magazin tovari — biroz ustunlik (Pro tarif qiymati).
Sotib bo'lmaydigan tovarlar (tugagan, stop-list, sotuvi to'xtatilgan) har doim oxirida.
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import Order, Product, Sharh, Store, _as_aware, _now, qaynoq_faol, skidka_faol

# Bayes o'rtachasi: shuncha «virtual» fikr o'rtacha baho bilan qo'shilgandek hisoblanadi.
BAYES_FIKR = 5
BAYES_ORTACHA = 4.0
YANGI_KUN = 14
SOTILMAGAN_HOLATLAR = ("bekor_qilindi", "mijoz_rad_etdi", "tolov_kutilmoqda")


def reytinglar(db: Session) -> dict[int, tuple[float, int]]:
    """{product_id: (o'rtacha baho, fikrlar soni)}"""
    rows = db.execute(select(Sharh.product_id, func.avg(Sharh.baho), func.count(Sharh.id)).group_by(Sharh.product_id)).all()
    return {pid: (round(float(avg), 1), int(n)) for pid, avg, n in rows}


def sotilganlar(db: Session) -> dict[int, int]:
    """{product_id: sotilgan dona} — bekor qilingan va to'lanmagan buyurtmalar hisobga olinmaydi."""
    result: dict[int, int] = {}
    for items in db.scalars(select(Order.mahsulotlar).where(Order.holat.not_in(SOTILMAGAN_HOLATLAR))).all():
        for item in items or []:
            pid = item.get("product_id") if isinstance(item, dict) else None
            if pid:
                result[pid] = result.get(pid, 0) + int(item.get("soni") or 1)
    return result


def tavsiya_bali(product: Product, store: Store, reyting: tuple[float, int] | None, sotilgan: int,
                 hozir: datetime | None = None) -> float:
    hozir = hozir or _now()
    ortacha, soni = reyting or (0.0, 0)
    bayes = (BAYES_ORTACHA * BAYES_FIKR + ortacha * soni) / (BAYES_FIKR + soni)
    ball = (bayes - BAYES_ORTACHA) * 4          # −16 … +4: yomon baholar kuchli tushiradi
    ball += math.log1p(sotilgan) * 1.5           # 1 → 1.0, 10 → 3.6, 100 → 6.9
    if skidka_faol(product, hozir):
        ball += 1.5
    if qaynoq_faol(product, hozir):
        ball += 2.5
    yaratilgan = _as_aware(product.yaratilgan_vaqt)
    if yaratilgan and hozir - yaratilgan < timedelta(days=YANGI_KUN):
        ball += 1.0
    if store.tarif_turi == "pro":
        ball += 0.5
    sotib_bolmaydi = (product.stop_list or store.holat != "faol"
                      or (product.miqdor is not None and product.miqdor <= 0))
    return ball - (1000 if sotib_bolmaydi else 0)
