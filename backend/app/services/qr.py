"""QR kod: buyurtma kodi xaridor ilovasida QR ko'rinishida, sotuvchi kamera bilan skanerlaydi.

QR ichida: «ARZON:<kod>» (buyurtma) yoki «ARZON-SOVGA:<kod>» (sovg'a aksiyasi). Qo'lda yozilgan oddiy
6 belgili kod ham qabul qilinadi. Eski ilovada (kamera moduli yo'q) sotuvchi QR ni suratga oladi —
server rasmdan o'qiydi (zxing-cpp).
"""
from __future__ import annotations

import io
import logging

logger = logging.getLogger("arzon.qr")
PREFIKSLAR = ("ARZON-SOVGA:", "ARZON:")


def kodni_ajrat(matn: str) -> str:
    """«ARZON:A1B2C3» / «arzon-sovga:a1b2c3» / « a1b2c3 » → «A1B2C3»."""
    t = (matn or "").strip().upper()
    for p in PREFIKSLAR:
        if t.startswith(p):
            return t[len(p):].strip()
    return t


def rasmdan_oqish(raw: bytes) -> str | None:
    try:
        import zxingcpp
        from PIL import Image, ImageOps
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("L")
        img.thumbnail((1600, 1600))
        for natija in zxingcpp.read_barcodes(img):
            if natija.text:
                return natija.text
    except Exception as exc:  # buzilgan rasm yoki kutubxona yo'q
        logger.warning("QR o'qilmadi: %s", type(exc).__name__)
    return None
