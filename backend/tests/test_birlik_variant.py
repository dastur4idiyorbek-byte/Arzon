"""O'lchov birligi (ml, kg...), har xil narxli variantlar, o'lcham/rang saqlanishi va buyurtmaga yozilishi."""
from backend.tests.test_step3 import _store, _tg_user


def _setup(client):
    seller, seller_id = _tg_user(10)
    buyer, _ = _tg_user(1)
    sid, _ = _store(admin_ids=[seller_id])
    return seller, buyer, sid


def test_size_colour_unit_and_visibility_are_saved(client):
    seller, _, sid = _setup(client)
    r = client.post(f"/api/admin/stores/{sid}/products", headers=seller, json={
        "nomi": "Ko'ylak", "narxi": 100, "olcham": "S, M,L", "rang": "qora,oq", "rasm_nisbati": "3:4",
        "korinish": "mahfiy", "birlik": "dona"})
    assert r.status_code == 200, r.text
    p = next(x for x in client.get(f"/api/admin/stores/{sid}/products", headers=seller).json() if x["id"] == r.json()["id"])
    assert (p["olcham"], p["rang"], p["rasm_nisbati"], p["korinish"], p["birlik"]) == ("S, M,L", "qora,oq", "3:4", "mahfiy", "dona")
    too_long = client.post(f"/api/admin/stores/{sid}/products", headers=seller, json={"nomi": "X", "narxi": 1, "olcham": "x" * 65})
    assert too_long.status_code == 422


def test_variants_set_price_and_go_into_order(client):
    seller, buyer, sid = _setup(client)
    r = client.post(f"/api/admin/stores/{sid}/products", headers=seller, json={
        "nomi": "Black Oud", "narxi": 999, "birlik": "dona", "variant_turi": "Hajmi", "skidka_foizi": 10,
        "variantlar": [{"nomi": "30 ml", "narx": 2400}, {"nomi": "50 ml", "narx": 4000}]})
    pid = r.json()["id"]
    cat = next(x for x in client.get("/api/products").json() if x["id"] == pid)
    assert cat["narxi"] == 2400  # eng arzon variant
    assert [v["sotuv_narxi"] for v in cat["variantlar"]] == [2160, 3600]  # 10% chegirma variantga ham

    bad = client.post("/api/checkout", headers=buyer, json={"items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "pickup"})
    assert bad.status_code == 400 and "hajmi" in bad.json()["detail"]
    ok = client.post("/api/checkout", headers=buyer, json={
        "items": [{"product_id": pid, "soni": 2, "variant": "50 ml"}], "yetkazish_turi": "pickup"})
    o = ok.json()["buyurtmalar"][0]
    assert o["jami_narx"] == 7200
    line = next(x for x in client.get("/api/orders", headers=buyer).json() if x["id"] == o["id"])["mahsulotlar"][0]
    assert line["variant"] == "50 ml" and line["birlik"] == "dona" and line["narxi"] == 3600


def test_sold_by_ml_with_minimum_step(client):
    seller, buyer, sid = _setup(client)
    pid = client.post(f"/api/admin/stores/{sid}/products", headers=seller, json={
        "nomi": "Atir quyma", "narxi": 80, "birlik": "ml", "qadam": 10, "olcham": "S,M", "rang": "qora"}).json()["id"]
    few = client.post("/api/checkout", headers=buyer, json={"items": [{"product_id": pid, "soni": 5}], "yetkazish_turi": "pickup"})
    assert few.status_code == 400 and "10 ml" in few.json()["detail"]
    o = client.post("/api/checkout", headers=buyer, json={
        "items": [{"product_id": pid, "soni": 30, "olcham": "M", "rang": "qora"}], "yetkazish_turi": "pickup"}).json()["buyurtmalar"][0]
    assert o["jami_narx"] == 2400
    line = next(x for x in client.get("/api/orders", headers=buyer).json() if x["id"] == o["id"])["mahsulotlar"][0]
    assert {k: line[k] for k in ("product_id", "nomi", "narxi", "soni", "olcham", "rang", "birlik", "asl_narx")} == {
        "product_id": pid, "nomi": "Atir quyma", "narxi": 80, "soni": 30, "olcham": "M", "rang": "qora", "birlik": "ml", "asl_narx": 80}


def test_order_shows_full_price_breakdown_and_timeline(client):
    from backend.app.database import SessionLocal
    from backend.app.models import Order, PromoCode
    seller, buyer, sid = _setup(client)
    pid = client.post(f"/api/admin/stores/{sid}/products", headers=seller, json={
        "nomi": "Black Oud", "narxi": 800, "skidka_foizi": 10, "rasm_url": "/media/db/7"}).json()["id"]
    with SessionLocal() as db:
        db.add(PromoCode(store_id=sid, kod="YOZ5", chegirma_foizi=5)); db.commit()
    oid = client.post("/api/checkout", headers=buyer, json={
        "items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "pickup", "promo_kod": "YOZ5"}).json()["buyurtmalar"][0]["id"]
    o = next(x for x in client.get("/api/orders", headers=buyer).json() if x["id"] == oid)
    assert (o["asl_summa"], o["chegirma_summa"], o["tovar_summa"], o["promo_summa"], o["jami_narx"]) == (800, 80, 720, 36, 684)
    assert o["promo_kod"] == "YOZ5" and o["promo_foiz"] == 5
    assert o["mahsulotlar"][0]["rasm_url"] == "/media/db/7"
    assert "tolov_kutilmoqda" in o["tarix"]
    with SessionLocal() as db:
        x = db.get(Order, oid); x.tolov_holati = "tasdiqlandi"; x.holat = "yangi"; db.commit()
    client.post(f"/api/admin/orders/{oid}/accept", headers=seller)
    client.post(f"/api/admin/orders/{oid}/tayyor", headers=seller)
    client.post(f"/api/admin/orders/{oid}/delivered", headers=seller)
    o = next(x for x in client.get("/api/orders", headers=buyer).json() if x["id"] == oid)
    assert {"yangi", "tayyorlanmoqda", "tayyor", "topshirildi"} <= set(o["tarix"])


def test_old_order_without_promo_record_still_explains_difference(client):
    from backend.app.database import SessionLocal
    from backend.app.models import Order
    seller, buyer, sid = _setup(client)
    pid = client.post(f"/api/admin/stores/{sid}/products", headers=seller, json={"nomi": "Oud", "narxi": 800, "skidka_foizi": 5}).json()["id"]
    oid = client.post("/api/checkout", headers=buyer, json={"items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "pickup"}).json()["buyurtmalar"][0]["id"]
    with SessionLocal() as db:  # eski buyurtma kabi: asl narx va promo yozilmagan, jami promo bilan 684
        o = db.get(Order, oid)
        o.mahsulotlar = [{"product_id": pid, "nomi": "Oud", "narxi": 760, "soni": 1}]
        o.jami_narx = 684; o.promo_summa = None; o.promo_kod = None; db.commit()
    x = next(y for y in client.get("/api/orders", headers=buyer).json() if y["id"] == oid)
    assert (x["asl_summa"], x["chegirma_summa"], x["promo_summa"], x["promo_foiz"]) == (800, 40, 76, 10)
    p = client.get(f"/api/products/{pid}").json()
    assert p["id"] == pid and p["nomi"] == "Oud"
    assert client.get("/api/products/99999").status_code == 404
