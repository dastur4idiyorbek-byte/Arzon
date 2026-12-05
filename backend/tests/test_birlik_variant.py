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
    assert line == {"product_id": pid, "nomi": "Atir quyma", "narxi": 80, "soni": 30,
                                        "olcham": "M", "rang": "qora", "birlik": "ml"}
