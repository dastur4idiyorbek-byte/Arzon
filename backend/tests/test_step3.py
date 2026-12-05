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


def test_courier_checkout_splits_50_percent_plus_delivery(client, yetkazish):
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


def test_lite_request_needs_only_name_and_passport(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777, "Boss")
    seller, seller_id = _tg_user(303, tel="+998901112233", tel_tasdiqlangan=True)
    r = client.post("/api/super-admin/seller-requests", headers=seller, json=dict(
        tarif_turi="lite", fish="Ali Valiyev", email="ali@mail.uz",
        pasport_oldi_url="/m/1", pasport_orqa_url="/m/2", selfi_pasport_url="/m/3"))
    assert r.status_code == 200
    req = next(x for x in client.get("/api/super-admin/seller-requests", headers=boss).json() if x["id"] == r.json()["id"])
    assert (req["dokon_nomi"], req["tel"], req["email"]) == ("Ali Valiyev", "+998901112233", "ali@mail.uz")
    # pasportsiz yangi ariza qabul qilinmaydi
    assert client.post("/api/super-admin/seller-requests", headers=seller, json=dict(
        tarif_turi="lite", fish="Ali Valiyev")).status_code == 400


def test_pro_request_requires_store_details_and_sets_logo(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777, "Boss")
    seller, _ = _tg_user(304)
    base = dict(tarif_turi="pro", fish="Ali", pasport_oldi_url="/m/1", pasport_orqa_url="/m/2", selfi_pasport_url="/m/3")
    bad = client.post("/api/super-admin/seller-requests", headers=seller, json=base)
    assert bad.status_code == 400 and "nomi" in bad.json()["detail"]
    rid = client.post("/api/super-admin/seller-requests", headers=seller, json=dict(
        base, dokon_nomi="Zamon", boshqaruvchi_ismi="Vali", manzil="Toshkent", ish_vaqti="9-21",
        tel="+998900000000", logotip_url="/m/logo")).json()["id"]
    client.post(f"/api/super-admin/seller-requests/{rid}/decision", headers=boss, json={"holat": "tasdiqlandi"})
    with SessionLocal() as db:
        store = db.query(Store).one()
        assert (store.nomi, store.boshqaruvchi_ismi, store.logotip, store.logo) == ("Zamon", "Vali", "/m/logo", None)


def test_renewal_extends_without_passport_and_keeps_store(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777, "Boss")
    seller, seller_id = _tg_user(305)
    rid = _seller_request(client, seller, dokon_nomi="Shop").json()["id"]
    client.post(f"/api/super-admin/seller-requests/{rid}/decision", headers=boss, json={"holat": "tasdiqlandi"})
    r = client.post("/api/super-admin/seller-requests", headers=seller, json=dict(
        sorov_turi="yangilash", tarif_turi="lite", fish="A B"))
    assert r.status_code == 200
    client.post(f"/api/super-admin/seller-requests/{r.json()['id']}/decision", headers=boss, json={"holat": "tasdiqlandi"})
    with SessionLocal() as db:
        store = db.query(Store).one()
        exp = store.arenda_muddati_tugashi
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        assert store.nomi == "Shop" and store.pasport_oldi_url == "/m/1"
        assert exp - datetime.now(timezone.utc) > timedelta(days=59)


def test_tariff_description_is_public(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777, "Boss")
    tid = client.post("/api/super-admin/tariffs", headers=boss, json={"turi": "pro", "nomi": "Pro", "oylik_narx": 1, "tavsif": "Katalogda o'z sahifangiz"}).json()["id"]
    assert client.get("/api/tariflar").json()[0]["tavsif"] == "Katalogda o'z sahifangiz"
    client.patch(f"/api/super-admin/tariffs/{tid}", headers=boss, json={"tavsif": "Yangi"})
    assert client.get("/api/tariflar").json()[0]["tavsif"] == "Yangi"


def test_cafe_tariff_must_match_cafe_store(client):
    seller, _ = _tg_user(302)
    assert _seller_request(client, seller, dokon_turi="kafe", tarif_turi="lite").status_code == 400


def test_seller_request_requires_telegram(client):
    seller, _ = _register(client, "no-tg@example.test")
    r = _seller_request(client, seller)
    assert r.status_code == 403 and "Telegram" in r.json()["detail"]


def test_customer_cannot_cancel_or_reject_orders(client, yetkazish):
    headers, _ = _register(client, "h@example.test")
    _, pid = _store()
    oid = client.post("/api/checkout", headers=headers, json={
        "items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "kuryer", "manzil": "x"}
    ).json()["buyurtmalar"][0]["id"]
    assert client.post(f"/api/orders/{oid}/mijoz-rad-etdi", headers=headers).status_code in (404, 405)


def test_decision_sends_telegram_welcome_and_panel_counts(client, monkeypatch):
    from backend.app.routers import super_admin as sa
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    sent = []
    monkeypatch.setattr(sa, "tg_notify", lambda tid, text: sent.append((tid, text)) or True)
    boss, _ = _tg_user(777, "Boss")
    seller, _ = _tg_user(306)
    rid = _seller_request(client, seller, dokon_nomi="Yulduz").json()["id"]
    client.post(f"/api/super-admin/seller-requests/{rid}/decision", headers=boss, json={"holat": "tasdiqlandi"})
    assert sent and sent[-1][0] == 306 and "Xush kelibsiz" in sent[-1][1] and "Magazin boshqaruvi" in sent[-1][1]
    stores = client.get("/api/admin/stores", headers=seller).json()
    assert stores[0]["mahsulot_soni"] == 0 and stores[0]["yangi_buyurtmalar"] == 0

    other, _ = _tg_user(307)
    rid2 = _seller_request(client, other, dokon_nomi="Rad").json()["id"]
    client.post(f"/api/super-admin/seller-requests/{rid2}/decision", headers=boss, json={"holat": "rad_etildi"})
    assert sent[-1][0] == 307 and "rad etildi" in sent[-1][1]


def test_tariff_type_is_normalized(client, monkeypatch):
    from backend.app.database import _normalize_data
    from backend.app.models import ObunaTarif
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777, "Boss")
    assert client.post("/api/super-admin/tariffs", headers=boss, json={"turi": " Pro ", "nomi": "Pro", "oylik_narx": 5}).status_code == 200
    assert client.post("/api/super-admin/tariffs", headers=boss, json={"turi": "gold", "nomi": "X"}).status_code == 422
    with SessionLocal() as db:
        db.add(ObunaTarif(turi="LITE", nomi="Eski", oylik_narx=1)); db.commit()
    _normalize_data()
    assert sorted(t["turi"] for t in client.get("/api/tariflar").json()) == ["lite", "pro"]


def test_catalog_returns_discount_sizes_and_expired_discount_falls_back(client):
    sid, pid = _store()
    with SessionLocal() as db:
        p = db.get(Product, pid)
        p.skidka_foizi, p.yakuniy_narx, p.olcham, p.rang = 20, 80, "S,M,L", "qora,oq"
        p.skidka_muddati = datetime.now(timezone.utc) + timedelta(days=3)
        old = Product(store_id=sid, nomi="Eski", narxi=100, skidka_foizi=50, yakuniy_narx=50,
                      skidka_muddati=datetime.now(timezone.utc) - timedelta(hours=1))
        db.add(old); db.commit(); old_id = old.id
    items = {x["id"]: x for x in client.get("/api/products").json()}
    a = items[pid]
    assert (a["sotuv_narxi"], a["skidka_foizi"], a["olcham"], a["rang"]) == (80, 20, "S,M,L", "qora,oq")
    assert a["skidka_muddati"] and a["sharhlar_soni"] == 0 and a["reyting"] is None
    b = items[old_id]
    assert (b["sotuv_narxi"], b["skidka_foizi"], b["skidka_muddati"]) == (100, 0, None)
    # muddati o'tgan chegirma checkout'da ham qo'llanmaydi
    headers, _ = _register(client, "exp@example.test")
    o = client.post("/api/checkout", headers=headers, json={"items": [{"product_id": old_id, "soni": 1}],
                                                            "yetkazish_turi": "pickup"}).json()["buyurtmalar"][0]
    assert o["jami_narx"] == 100


def test_reviews_require_login_one_per_user_and_affect_order(client):
    sid, pid = _store()
    with SessionLocal() as db:
        other = Product(store_id=sid, nomi="Q", narxi=100); db.add(other); db.commit(); other_id = other.id
    assert client.post(f"/api/products/{pid}/sharhlar", json={"baho": 5}).status_code == 401
    a, _ = _tg_user(401, "Ali Valiyev")
    b, _ = _tg_user(402, "Vali")
    assert client.post(f"/api/products/{pid}/sharhlar", headers=a, json={"baho": 6}).status_code == 422
    client.post(f"/api/products/{pid}/sharhlar", headers=a, json={"baho": 3, "matn": "o'rtacha"})
    client.post(f"/api/products/{pid}/sharhlar", headers=a, json={"baho": 5, "matn": "zo'r"})  # yangilanadi
    client.post(f"/api/products/{pid}/sharhlar", headers=b, json={"baho": 4})
    r = client.get(f"/api/products/{pid}/sharhlar", headers=a).json()
    assert (r["ortacha"], r["soni"], r["taqsimot"]["5"]) == (4.5, 2, 1)
    assert r["mening"]["matn"] == "zo'r" and {x["ism"] for x in r["sharhlar"]} == {"Ali V.", "Vali"}
    guest = client.get(f"/api/products/{pid}/sharhlar").json()
    assert guest["mening"] is None and not any(x["meniki"] for x in guest["sharhlar"])
    # bahosi yaxshi tovar «Tavsiya» tartibida tepada
    ids = [x["id"] for x in client.get("/api/products").json()]
    assert ids.index(pid) < ids.index(other_id)
    assert client.delete(f"/api/products/{pid}/sharhlar", headers=b).json()["ochirildi"]


def test_seller_cannot_review_own_product(client):
    seller, uid = _tg_user(403)
    sid, pid = _store(admin_ids=[uid])
    assert client.post(f"/api/products/{pid}/sharhlar", headers=seller, json={"baho": 5}).status_code == 403


def test_pro_tariff_can_open_cafe_but_lite_cannot(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777, "Boss")
    seller, _ = _tg_user(404)
    full = dict(tarif_turi="pro", dokon_turi="kafe", boshqaruvchi_ismi="Vali", manzil="Toshkent", ish_vaqti="9-21",
                tel="+998900000000", dokon_nomi="Lavash House")
    assert _seller_request(client, seller, tarif_turi="lite", dokon_turi="kafe").status_code == 400
    r = _seller_request(client, seller, **full)
    assert r.status_code == 200
    client.post(f"/api/super-admin/seller-requests/{r.json()['id']}/decision", headers=boss, json={"holat": "tasdiqlandi"})
    cafes = [s for s in client.get("/api/stores").json() if s["turi"] == "kafe"]
    assert [c["nomi"] for c in cafes] == ["Lavash House"]
    me = client.get("/api/auth/me", headers=seller).json()["user"]
    assert me["obunalar"][0]["turi"] == "kafe" and me["obunalar"][0]["tarif_turi"] == "pro"


def test_store_photos_up_to_six_first_is_main(client):
    seller, uid = _tg_user(405)
    sid, _ = _store(admin_ids=[uid], logo="/m/eski")
    assert client.get(f"/api/stores/{sid}").json()["rasmlar"] == ["/m/eski"]  # eski do'kon: bitta rasm
    r = client.patch(f"/api/admin/stores/{sid}", headers=seller, json={"rasmlar": ["/m/1", " ", "/m/2", "/m/3"]})
    assert r.status_code == 200
    d = client.get(f"/api/stores/{sid}").json()
    assert d["rasmlar"] == ["/m/1", "/m/2", "/m/3"] and d["logo"] == "/m/1"
    assert client.patch(f"/api/admin/stores/{sid}", headers=seller, json={"rasmlar": [f"/m/{i}" for i in range(7)]}).status_code == 422
    client.patch(f"/api/admin/stores/{sid}", headers=seller, json={"logo": "/m/yangi"})  # eski ilova faqat logo yuborsa
    assert client.get(f"/api/stores/{sid}").json()["rasmlar"] == ["/m/yangi", "/m/2", "/m/3"]


def test_hot_deal_stacks_on_discount_notifies_once_a_day(client, monkeypatch):
    from backend.app.routers import admin as admin_router
    sent = []
    monkeypatch.setattr(admin_router, "send_push_many", lambda tokens, t, b, d=None: sent.append((tuple(tokens), t)) or len(tokens))
    seller, uid = _tg_user(406)
    sid, pid = _store(admin_ids=[uid])
    with SessionLocal() as db:
        p = db.get(Product, pid)
        p.skidka_foizi, p.yakuniy_narx, p.olcham, p.tavsif = 20, 80, "S,M", "Zo'r"
        db.add(User(telegram_id=407, ism="Xaridor", expo_push_token="ExponentPushToken[abc]"))
        db.get(User, uid).expo_push_token = "ExponentPushToken[seller]"
        db.commit()
    r = client.post(f"/api/admin/products/{pid}/qaynoq", headers=seller, json={"foiz": 25, "soat": 24}).json()
    assert (r["sotuv_narxi"], r["umumiy_foiz"], r["xabar_yuborildi"]) == (60, 40, True)
    assert sent == [(("ExponentPushToken[abc]",), "🔥 Qaynoq narx: −40%")]  # sotuvchining o'ziga emas
    item = next(x for x in client.get("/api/products").json() if x["id"] == pid)
    assert (item["sotuv_narxi"], item["qaynoq_foizi"], item["umumiy_foiz"]) == (60, 25, 40) and item["qaynoq_tugash"]
    # sutkada bir martadan ko'p xabar yo'q
    assert client.post(f"/api/admin/products/{pid}/qaynoq", headers=seller, json={"foiz": 30, "soat": 3}).json()["xabar_yuborildi"] is False
    assert len(sent) == 1
    # checkout qaynoq narxni oladi
    buyer, _ = _register(client, "hot@example.test")
    o = client.post("/api/checkout", headers=buyer, json={"items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "pickup"}).json()
    assert o["buyurtmalar"][0]["jami_narx"] == 56
    # admin ro'yxati tahrirlash uchun to'liq ma'lumot beradi
    row = client.get(f"/api/admin/stores/{sid}/products", headers=seller).json()[0]
    assert (row["olcham"], row["tavsif"], row["qaynoq_foizi"]) == ("S,M", "Zo'r", 30)
    client.delete(f"/api/admin/products/{pid}/qaynoq", headers=seller)
    item = next(x for x in client.get("/api/products").json() if x["id"] == pid)
    assert (item["sotuv_narxi"], item["qaynoq_foizi"]) == (80, 0)
    assert client.post(f"/api/admin/products/{pid}/qaynoq", headers=seller, json={"foiz": 95, "soat": 3}).status_code == 422


def _tolangan_buyurtma(client, seller, sid, pid, user_id):
    """To'lov cheki yuklangan buyurtma → sotuvchi to'lovni tasdiqlaydi (aksiya xaridni shu yerda sanaydi)."""
    from backend.app.models import Order
    import secrets
    with SessionLocal() as db:
        o = Order(store_id=sid, user_id=user_id, mahsulotlar=[{"product_id": pid, "soni": 1}], jami_narx=100,
                  holat="tolov_kutilmoqda", kod=secrets.token_hex(3).upper(), chek_rasm_url="/m/chek")
        db.add(o); db.commit()
        oid = o.id
    assert client.post(f"/api/admin/orders/{oid}/payment/accept", headers=seller).status_code == 200
    return oid


def test_gift_codes_spread_randomly_one_per_block(client):
    from backend.app.models import AksiyaKod, Order
    seller, uid = _tg_user(410)
    sid, pid = _store(admin_ids=[uid], tarif_turi="lite")  # Lite ham aksiya qila oladi
    a = client.post(f"/api/admin/stores/{sid}/aksiya", headers=seller, json={"kodlar_soni": 3, "oraliq": 4}).json()
    assert (a["jami_xarid"], len(a["kodlar"])) == (12, 3) and all(len(k["kod"]) == 6 for k in a["kodlar"])
    assert "navbat" not in a["kodlar"][0]  # nechanchi xaridda chiqishi sir
    assert client.post(f"/api/admin/stores/{sid}/aksiya", headers=seller, json={"kodlar_soni": 1, "oraliq": 2}).status_code == 400

    _tolangan_buyurtma(client, seller, sid, pid, uid)  # sotuvchining o'z xaridi sanalmaydi
    buyer, bid = _register(client, "gift@example.test")
    oids = [_tolangan_buyurtma(client, seller, sid, pid, bid) for _ in range(12)]
    with SessionLocal() as db:
        chiqqan = db.query(AksiyaKod).filter(AksiyaKod.order_id.isnot(None)).all()
        joylar = sorted(oids.index(k.order_id) // 4 for k in chiqqan)
    assert joylar == [0, 1, 2]  # har 4 talik blokda aynan bitta kod

    orders = client.get("/api/orders", headers=buyer).json()
    sovgali = [o for o in orders if o["sovga_kodi"]]
    assert len(sovgali) == 3 and {o["sovga_kodi"] for o in sovgali} == {k["kod"] for k in a["kodlar"]}

    kod = sovgali[0]["sovga_kodi"]
    t = client.post(f"/api/admin/stores/{sid}/aksiya/tekshir", headers=seller, json={"kod": kod.lower()}).json()
    assert t["holat"] == "chiqdi"
    client.patch(f"/api/admin/aksiya-kod/{t['id']}", headers=seller, json={"eslatma": "quloqchin"})
    assert client.post(f"/api/admin/aksiya-kod/{t['id']}/berildi", headers=seller).json()["holat"] == "berildi"
    assert client.post(f"/api/admin/aksiya-kod/{t['id']}/berildi", headers=seller).status_code == 400  # ikki marta emas
    d = client.get(f"/api/admin/stores/{sid}/aksiya", headers=seller).json()["faol"]
    assert d["soni"]["berildi"] == 1 and d["hisoblagich"] == 12
    # hamma kod tarqatilgan — yangi aksiya ochsa bo'ladi (eskisi avtomatik yopiladi)
    assert client.post(f"/api/admin/stores/{sid}/aksiya", headers=seller, json={"kodlar_soni": 1, "oraliq": 1}).status_code == 200
    # boshqa do'kon sotuvchisi bu kodlarga tegolmaydi
    other, ouid = _tg_user(411)
    _store(admin_ids=[ouid])
    assert client.post(f"/api/admin/aksiya-kod/{t['id']}/berildi", headers=other).status_code == 403


def test_rejected_order_returns_gift_code_to_pool(client):
    from backend.app.models import Aksiya, AksiyaKod, Order
    from backend.app.services.aksiya import kodni_qaytarish
    seller, uid = _tg_user(412)
    sid, pid = _store(admin_ids=[uid])
    client.post(f"/api/admin/stores/{sid}/aksiya", headers=seller, json={"kodlar_soni": 1, "oraliq": 1})
    _, bid = _register(client, "rad@example.test")
    oid = _tolangan_buyurtma(client, seller, sid, pid, bid)
    with SessionLocal() as db:
        kodni_qaytarish(db, db.get(Order, oid)); db.commit()
        k = db.query(AksiyaKod).one()
        assert (k.holat, k.order_id, k.navbat) == ("kutilmoqda", None, 2)
    oid2 = _tolangan_buyurtma(client, seller, sid, pid, bid)
    with SessionLocal() as db:
        assert db.query(AksiyaKod).one().order_id == oid2


def test_price_raise_during_gift_campaign_warns_super_admin(client, monkeypatch):
    from backend.app.services import aksiya as aksiya_service
    sent = []
    monkeypatch.setattr(aksiya_service, "notify_user", lambda tg, text: sent.append((tg, text)) or True)
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "900")
    seller, uid = _tg_user(413)
    sid, pid = _store(admin_ids=[uid])
    body = {"nomi": "P", "narxi": 100, "skidka_foizi": 10}
    assert client.patch(f"/api/admin/products/{pid}", headers=seller, json=body).json()["ogohlantirish"] is None  # aksiya yo'q
    client.post(f"/api/admin/stores/{sid}/aksiya", headers=seller, json={"kodlar_soni": 1, "oraliq": 5})
    assert client.patch(f"/api/admin/products/{pid}", headers=seller, json={**body, "narxi": 90}).json()["ogohlantirish"] is None  # arzonlatish — mumkin
    r = client.patch(f"/api/admin/products/{pid}", headers=seller, json={"nomi": "P", "narxi": 150, "skidka_foizi": 0}).json()
    assert "narx oshirildi" in r["ogohlantirish"] and "olib tashlandi" in r["ogohlantirish"]
    assert sent and sent[0][0] == 900 and "qimor xavfi" in sent[0][1]
    admin, _ = _tg_user(900)
    w = client.get("/api/super-admin/aksiya-ogohlantirishlari", headers=admin).json()
    assert w[0]["store_id"] == sid and len(w[0]["ogohlantirishlar"]) == 1
    assert client.get("/api/super-admin/aksiya-ogohlantirishlari", headers=seller).status_code == 403
