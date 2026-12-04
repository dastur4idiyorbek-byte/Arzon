"""ARZON 2.0 business-rule tests: checkout maths, seller approval, security."""
from datetime import datetime, timedelta, timezone

from backend.app.config import settings
from backend.app.database import SessionLocal
from backend.app.models import PickupPoint, Product, Store, User


def _register(client, email):
    r = client.post("/api/auth/register", json={"email": email, "parol": "secret123", "ism": "T"})
    assert r.status_code == 200
    body = r.json()
    return {"Authorization": f"Bearer {body['token']}"}, body["user"]["id"]


def _tg_user(telegram_id, ism="T", **extra):
    from backend.app.services.auth import make_token
    with SessionLocal() as db:
        user = User(telegram_id=telegram_id, ism=ism, **extra)
        db.add(user); db.commit(); db.refresh(user)
        return {"Authorization": f"Bearer {make_token(user.id)}"}, user.id


def _store(**kw):
    with SessionLocal() as db:
        data = dict(nomi="S", turi="magazin", tarif_turi="pro", holat="faol", kuryer_narxi=20)
        data.update(kw)
        store = Store(**data)
        db.add(store); db.flush()
        product = Product(store_id=store.id, nomi="P", narxi=100)
        db.add(product); db.commit()
        return store.id, product.id


def test_courier_checkout_splits_50_percent_plus_delivery(client):
    headers, _ = _register(client, "a@example.test")
    _, pid = _store()
    r = client.post("/api/checkout", headers=headers, json={
        "items": [{"product_id": pid, "soni": 2}], "yetkazish_turi": "kuryer", "manzil": "Bishkek"})
    o = r.json()["buyurtmalar"][0]
    assert o["jami_narx"] == 200 and o["oldindan_summa"] == 120 and o["qoldiq_summa"] == 100


def test_pro_pickup_is_full_prepayment(client):
    headers, _ = _register(client, "b@example.test")
    _, pid = _store()
    r = client.post("/api/checkout", headers=headers, json={
        "items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "pickup"})
    o = r.json()["buyurtmalar"][0]
    assert o["oldindan_summa"] == 100 and o["qoldiq_summa"] == 0


def test_lite_pickup_requires_photo_and_gps(client):
    headers, _ = _register(client, "c@example.test")
    sid, pid = _store(tarif_turi="lite")
    body = {"items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "pickup"}
    assert client.post("/api/checkout", headers=headers, json=body).status_code == 400
    with SessionLocal() as db:
        pp = PickupPoint(store_id=sid, nomi="N", manzil="M", rasm_url="/media/db/1",
                         lokatsiya_lat=42.8, lokatsiya_lng=74.6)
        db.add(pp); db.commit(); ppid = pp.id
    body["pickup_point_id"] = ppid
    assert client.post("/api/checkout", headers=headers, json=body).status_code == 200


def test_closed_cafe_and_paused_store_are_rejected(client):
    headers, _ = _register(client, "d@example.test")
    _, cafe_pid = _store(turi="kafe", tarif_turi="kafe", ochiq=False)
    _, paused_pid = _store(holat="vaqtincha_toxtatilgan")
    for pid in (cafe_pid, paused_pid):
        r = client.post("/api/checkout", headers=headers, json={
            "items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "pickup"})
        assert r.status_code in (400, 403)


def test_open_cafe_is_full_prepayment(client):
    headers, _ = _register(client, "e@example.test")
    _, pid = _store(turi="kafe", tarif_turi="kafe", ochiq=True)
    r = client.post("/api/checkout", headers=headers, json={
        "items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "kuryer", "manzil": "x"})
    o = r.json()["buyurtmalar"][0]
    assert o["oldindan_summa"] == 100 and o["qoldiq_summa"] == 0


def test_forgot_password_never_returns_token(client):
    _register(client, "f@example.test")
    r = client.post("/api/auth/forgot", json={"email": "f@example.test"})
    assert r.status_code == 200 and "reset_token" not in r.json()


def _seller_request(client, headers, **over):
    body = dict(sorov_turi="yangi", tarif_turi="lite", dokon_turi="magazin", fish="A B", tel="1",
                dokon_nomi="Shop", pasport_oldi_url="/m/1", pasport_orqa_url="/m/2", selfi_pasport_url="/m/3")
    body.update(over)
    r = client.post("/api/super-admin/seller-requests", headers=headers, json=body)
    return r


def test_seller_approval_sets_expiry_and_new_request_keeps_old_store(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777, "Boss")
    seller, seller_id = _tg_user(301)

    rid = _seller_request(client, seller).json()["id"]
    assert client.post(f"/api/super-admin/seller-requests/{rid}/decision", headers=boss,
                       json={"holat": "tasdiqlandi"}).status_code == 200
    with SessionLocal() as db:
        store = db.query(Store).one()
        exp = store.arenda_muddati_tugashi
        assert exp is not None
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        assert timedelta(days=29) < exp - datetime.now(timezone.utc) <= timedelta(days=30, minutes=1)

    rid2 = _seller_request(client, seller, dokon_nomi="Second").json()["id"]
    client.post(f"/api/super-admin/seller-requests/{rid2}/decision", headers=boss, json={"holat": "tasdiqlandi"})
    with SessionLocal() as db:
        assert sorted(s.nomi for s in db.query(Store).all()) == ["Second", "Shop"]


def test_cafe_tariff_must_match_cafe_store(client):
    seller, _ = _tg_user(302)
    assert _seller_request(client, seller, dokon_turi="kafe", tarif_turi="lite").status_code == 400


def test_seller_request_requires_telegram(client):
    seller, _ = _register(client, "no-tg@example.test")
    r = _seller_request(client, seller)
    assert r.status_code == 403 and "Telegram" in r.json()["detail"]


def test_customer_cannot_cancel_or_reject_orders(client):
    headers, _ = _register(client, "h@example.test")
    _, pid = _store()
    oid = client.post("/api/checkout", headers=headers, json={
        "items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "kuryer", "manzil": "x"}
    ).json()["buyurtmalar"][0]["id"]
    assert client.post(f"/api/orders/{oid}/mijoz-rad-etdi", headers=headers).status_code in (404, 405)
