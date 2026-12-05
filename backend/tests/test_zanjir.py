"""Zanjir: sotuvchi → xaridor → super-admin. Faqat punktdan olib ketish, «tayyor» holati, QR, osilib qolganlar."""
import io
from datetime import timedelta

from backend.app.config import settings
from backend.app.database import SessionLocal
from backend.app.models import Order, PickupPoint, Store, _now
from backend.tests.test_step3 import _store, _tg_user


def _buy(client, headers, pid, **body):
    payload = {"items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "pickup"}
    payload.update(body)
    return client.post("/api/checkout", headers=headers, json=payload)


def _paid(oid):
    with SessionLocal() as db:
        o = db.get(Order, oid); o.tolov_holati = "tasdiqlandi"; o.holat = "yangi"; db.commit()
        return o.kod


def test_delivery_is_off_by_default_and_super_admin_turns_it_on(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777)
    buyer, _ = _tg_user(1)
    _, pid = _store()
    assert client.get("/api/sozlamalar").json() == {"yetkazish_yoqilgan": False}
    r = _buy(client, buyer, pid, yetkazish_turi="kuryer", manzil="x")
    assert r.status_code == 400 and "punkt" in r.json()["detail"]
    assert _buy(client, buyer, pid).status_code == 200  # punktdan olish ishlaydi

    assert client.post("/api/super-admin/yetkazish", headers=buyer, json={"yoqilgan": True}).status_code == 403
    assert client.post("/api/super-admin/yetkazish", headers=boss, json={"yoqilgan": True}).json()["yetkazish_yoqilgan"]
    assert client.get("/api/super-admin/platform-setting", headers=boss).json()["yetkazish_yoqilgan"] is True
    assert client.get("/api/sozlamalar").json()["yetkazish_yoqilgan"] is True
    assert _buy(client, buyer, pid, yetkazish_turi="kuryer", manzil="x").status_code == 200


def test_lite_store_without_pickup_point_explains_why(client):
    buyer, _ = _tg_user(1)
    _, pid = _store(tarif_turi="lite", nomi="Lola")
    r = _buy(client, buyer, pid)
    assert r.status_code == 400 and "Lola" in r.json()["detail"] and "qo'shmagan" in r.json()["detail"]


def test_ready_for_pickup_then_scan_qr_and_hand_over(client, monkeypatch):
    seller, seller_id = _tg_user(10, "Seller")
    buyer, _ = _tg_user(1)
    sid, pid = _store(admin_ids=[seller_id], manzil="Chuy 1", ish_vaqti="9-18")
    pushes = []
    monkeypatch.setattr("backend.app.routers.admin.push_user", lambda db, u, t, b, d=None: pushes.append((t, b)) or True)
    o = _buy(client, buyer, pid).json()["buyurtmalar"][0]
    kod = _paid(o["id"])

    # Punkt yo'q — xaridor do'kon manzilini ko'radi
    mine = client.get("/api/orders", headers=buyer).json()
    joy = next(x for x in mine if x["id"] == o["id"])["olish_joyi"]
    assert joy["manzil"] == "Chuy 1" and joy["ish_vaqti"] == "9-18"

    assert client.post(f"/api/admin/orders/{o['id']}/tayyor", headers=seller).status_code == 400  # avval qabul
    client.post(f"/api/admin/orders/{o['id']}/accept", headers=seller)
    r = client.post(f"/api/admin/orders/{o['id']}/tayyor", headers=seller)
    assert r.json()["holat"] == "tayyor"
    assert any("tayyor" in t and "Chuy 1" in b for t, b in pushes)

    # Sotuvchi QR ni skaner qiladi: «ARZON:KOD» matni ham qabul qilinadi
    v = client.post(f"/api/admin/stores/{sid}/verify-code", headers=seller, json={"kod": f"ARZON:{kod.lower()}"})
    assert v.status_code == 200 and v.json()["holat"] == "tayyor" and v.json()["kod"] == kod
    assert client.post(f"/api/admin/orders/{o['id']}/delivered", headers=seller).json()["holat"] == "topshirildi"
    again = client.post(f"/api/admin/orders/{o['id']}/delivered", headers=seller)
    assert again.status_code == 400 and "allaqachon" in again.json()["detail"]


def test_pickup_point_is_shown_to_buyer(client):
    buyer, _ = _tg_user(1)
    sid, pid = _store()
    with SessionLocal() as db:
        pp = PickupPoint(store_id=sid, nomi="Punkt A", manzil="Lenin 5", ish_vaqti="10-20", holat="faol",
                         rasm_url="/m/p", lokatsiya_lat=42.87, lokatsiya_lng=74.6)
        db.add(pp); db.commit(); ppid = pp.id
    o = _buy(client, buyer, pid, pickup_point_id=ppid).json()["buyurtmalar"][0]
    joy = next(x for x in client.get("/api/orders", headers=buyer).json() if x["id"] == o["id"])["olish_joyi"]
    assert joy["nomi"] == "Punkt A" and joy["lat"] == 42.87


def test_qr_photo_is_decoded_on_server(client):
    import numpy as np
    import zxingcpp
    from PIL import Image
    seller, seller_id = _tg_user(10)
    _store(admin_ids=[seller_id])
    img = zxingcpp.create_barcode("ARZON:AB12CD", zxingcpp.BarcodeFormat.QRCode).to_image(scale=8)
    buf = io.BytesIO(); Image.fromarray(np.array(img)).convert("RGB").save(buf, "JPEG"); buf.seek(0)
    r = client.post("/api/admin/qr-oqish", headers=seller, files={"rasm": ("q.jpg", buf, "image/jpeg")})
    assert r.status_code == 200 and r.json() == {"matn": "ARZON:AB12CD", "kod": "AB12CD"}
    blank = io.BytesIO(); Image.new("RGB", (200, 200), "white").save(blank, "PNG"); blank.seek(0)
    assert client.post("/api/admin/qr-oqish", headers=seller, files={"rasm": ("b.png", blank, "image/png")}).status_code == 422


def test_daily_cancels_unpaid_and_reminds_seller(client, monkeypatch):
    from backend.app.services import daily
    seller, seller_id = _tg_user(10)
    buyer, _ = _tg_user(1)
    _, pid = _store(admin_ids=[seller_id])
    old = _buy(client, buyer, pid).json()["buyurtmalar"][0]["id"]
    fresh = _buy(client, buyer, pid).json()["buyurtmalar"][0]["id"]
    chekli = _buy(client, buyer, pid).json()["buyurtmalar"][0]["id"]
    tolangan = _buy(client, buyer, pid).json()["buyurtmalar"][0]["id"]
    _paid(tolangan)
    with SessionLocal() as db:
        db.get(Order, old).yaratilgan_vaqt = _now() - timedelta(hours=49)
        c = db.get(Order, chekli); c.chek_rasm_url = "/m/c"; c.yaratilgan_vaqt = _now() - timedelta(hours=60)
        db.commit()
    seller_msgs = []
    monkeypatch.setattr(daily, "push_user", lambda *a, **k: True)
    monkeypatch.setattr(daily, "push_store_admins", lambda db, s, t, b, d=None: seller_msgs.append(b) or 1)
    out = daily.daily_maintenance()
    assert out["stale_orders"] == 1 and out["seller_reminders"] == 1
    with SessionLocal() as db:
        assert db.get(Order, old).holat == "bekor_qilindi"
        assert db.get(Order, fresh).holat == "tolov_kutilmoqda"
        assert db.get(Order, chekli).holat == "tolov_kutilmoqda"  # chek bor — sotuvchi ko'rishi kerak
    assert "1 ta chek" in seller_msgs[0] and "1 ta to'langan" in seller_msgs[0]


def test_super_admin_hears_about_new_seller_request_and_complaint(client, monkeypatch):
    from backend.app.services import super_xabar
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    _tg_user(777)
    xabarlar = []
    monkeypatch.setattr(super_xabar, "notify_user", lambda tg, t: xabarlar.append((tg, t)) or True)
    monkeypatch.setattr(super_xabar, "push_user_id", lambda *a, **k: True)
    buyer, _ = _tg_user(1, tel="+996555")
    r = client.post("/api/super-admin/seller-requests", headers=buyer, json={
        "fish": "Ali Valiyev", "dokon_turi": "magazin", "tarif_turi": "lite", "sorov_turi": "yangi",
        "pasport_oldi_url": "/media/db/1", "pasport_orqa_url": "/media/db/2", "selfi_pasport_url": "/media/db/3"})
    assert r.status_code == 200, r.text
    assert any(tg == 777 and "sotuvchi arizasi" in t for tg, t in xabarlar)

    _, pid = _store()
    oid = _buy(client, buyer, pid).json()["buyurtmalar"][0]["id"]
    assert client.post("/api/shikoyat", headers=buyer, json={"order_id": oid, "matn": "Kech qoldi"}).status_code == 200
    assert any("shikoyat" in t and "Kech qoldi" in t for _, t in xabarlar)
