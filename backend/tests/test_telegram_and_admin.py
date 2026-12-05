"""Telegram login, role safety, complaints, zone delivery and seller panel."""
from backend.app.config import settings
from backend.app.database import SessionLocal
from backend.app.models import Order, Product, Store, User, YetkazishHudud
from backend.tests.test_step3 import _register, _store, _tg_user

SECRET = {"X-Telegram-Bot-Api-Secret-Token": "s3cret"}


def _configure(monkeypatch):
    monkeypatch.setattr(settings, "telegram_bot_username", "arzon_test_bot")
    monkeypatch.setattr(settings, "telegram_webhook_secret", "s3cret")
    monkeypatch.setattr(settings, "telegram_bot_token", "")  # no real Telegram calls in tests


def _start_bot(client, token, tg_id=4242):
    client.post("/api/telegram/webhook", headers=SECRET, json={"message": {
        "chat": {"id": tg_id, "type": "private"}, "text": f"/start {token}", "from": {"id": tg_id}}})


def _share_contact(client, tg_id=4242, contact_owner=None, phone="998901234567", name="Ali"):
    client.post("/api/telegram/webhook", headers=SECRET, json={"message": {
        "chat": {"id": tg_id, "type": "private"},
        "from": {"id": tg_id, "first_name": name, "username": "ali_u"},
        "contact": {"phone_number": phone, "user_id": contact_owner or tg_id}}})


def _confirm(client, token, tg_id=4242, name="Ali"):
    _start_bot(client, token, tg_id)
    _share_contact(client, tg_id, name=name)


def test_telegram_login_flow(client, monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "4242")
    start = client.post("/api/auth/telegram/start").json()
    assert start["bot_url"] == f"https://t.me/arzon_test_bot?start={start['token']}"
    assert client.post("/api/auth/telegram/poll", json={"token": start["token"]}).json() == {"holat": "kutilmoqda"}
    _confirm(client, start["token"])
    done = client.post("/api/auth/telegram/poll", json={"token": start["token"]}).json()
    assert done["holat"] == "tasdiqlandi" and done["token"]
    assert done["user"]["telegram_id"] == 4242 and "super_admin" in done["roles"]
    # Telegram tasdiqlagan raqam profilga yoziladi
    assert done["user"]["tel"] == "+998901234567" and done["user"]["tel_tasdiqlangan"] is True
    # qayta so'ralsa (ilova javobni yo'qotgan bo'lsa) — o'sha hisob, yangi hisob yaratilmaydi
    again = client.post("/api/auth/telegram/poll", json={"token": start["token"]}).json()
    assert again["user"]["id"] == done["user"]["id"]
    # the issued token really works
    headers = {"Authorization": f"Bearer {done['token']}"}
    assert client.get("/api/super-admin/reports", headers=headers).status_code == 200


def test_telegram_start_without_sharing_contact_does_not_log_in(client, monkeypatch):
    _configure(monkeypatch)
    token = client.post("/api/auth/telegram/start").json()["token"]
    _start_bot(client, token, 9)
    assert client.post("/api/auth/telegram/poll", json={"token": token}).json()["holat"] == "kutilmoqda"


def test_someone_elses_contact_is_rejected(client, monkeypatch):
    _configure(monkeypatch)
    token = client.post("/api/auth/telegram/start").json()["token"]
    _start_bot(client, token, 9)
    _share_contact(client, 9, contact_owner=10)  # boshqa odamning kontakti
    assert client.post("/api/auth/telegram/poll", json={"token": token}).json()["holat"] == "kutilmoqda"
    _share_contact(client, 11)  # /start bosmagan odam — hech narsa tasdiqlanmaydi
    assert client.post("/api/auth/telegram/poll", json={"token": token}).json()["holat"] == "kutilmoqda"


def test_link_telegram_to_email_account(client, monkeypatch):
    _configure(monkeypatch)
    headers, uid = _register(client, "link@example.test")
    assert client.post("/api/auth/telegram/link/start").status_code == 401
    token = client.post("/api/auth/telegram/link/start", headers=headers).json()["token"]
    _confirm(client, token, tg_id=555)
    done = client.post("/api/auth/telegram/poll", json={"token": token}).json()
    assert done["user"]["id"] == uid and done["user"]["telegram_id"] == 555
    assert done["user"]["email"] == "link@example.test" and done["user"]["tel_tasdiqlangan"] is True
    assert client.post("/api/auth/telegram/link/start", headers=headers).status_code == 409
    # qo'lda o'zgartirilgan raqam endi tasdiqlanmagan
    me = client.patch("/api/auth/me", headers=headers, json={"tel": "+998000000000"}).json()
    assert me["user"]["tel_tasdiqlangan"] is False


def test_link_to_telegram_of_another_account_offers_that_account(client, monkeypatch):
    """Ikkinchi qurilmada boshqa hisob ochilgan bo'lsa — Telegram egasining hisobiga o'tishni taklif qiladi."""
    _configure(monkeypatch)
    _, owner_id = _tg_user(555)
    headers, _ = _register(client, "other@example.test")
    token = client.post("/api/auth/telegram/link/start", headers=headers).json()["token"]
    _confirm(client, token, tg_id=555)
    r = client.post("/api/auth/telegram/poll", json={"token": token})
    assert r.status_code == 200 and r.json()["holat"] == "boshqa_hisob" and r.json()["user"]["id"] == owner_id
    assert client.get("/api/auth/me", headers=headers).json()["user"]["telegram_id"] is None  # email hisobi o'zgarmadi


def test_one_telegram_on_several_devices_at_once(client, monkeypatch):
    _configure(monkeypatch)
    t1 = client.post("/api/auth/telegram/start").json()["token"]
    t2 = client.post("/api/auth/telegram/start").json()["token"]
    _start_bot(client, t1, 777)
    _start_bot(client, t2, 777)
    _share_contact(client, 777)  # bitta raqam ulashish ikkala qurilmani tasdiqlaydi
    a = client.post("/api/auth/telegram/poll", json={"token": t1}).json()
    b = client.post("/api/auth/telegram/poll", json={"token": t2}).json()
    assert a["holat"] == b["holat"] == "tasdiqlandi" and a["user"]["id"] == b["user"]["id"]


def test_push_goes_to_every_device_and_logout_is_per_device(client, monkeypatch):
    from backend.app.services import push as push_service
    sent = []
    monkeypatch.setattr(push_service, "send_push", lambda token, t, b, d=None: sent.append(("one", token)) or True)
    monkeypatch.setattr(push_service, "send_push_many", lambda tokens, t, b, d=None: sent.append(("many", tuple(tokens))) or len(tokens))
    h1, uid = _tg_user(778)
    for tok in ("ExponentPushToken[tel]", "ExponentPushToken[planshet]"):
        assert client.post("/api/auth/push", headers=h1, json={"token": tok}).status_code == 200
    with SessionLocal() as db:
        assert push_service.push_user_id(db, uid, "Salom", "x")
    assert sent[-1] == ("many", ("ExponentPushToken[tel]", "ExponentPushToken[planshet]"))
    client.request("DELETE", "/api/auth/push", headers=h1, json={"token": "ExponentPushToken[tel]"})
    with SessionLocal() as db:
        push_service.push_user_id(db, uid, "Salom", "x")
    assert sent[-1] == ("one", "ExponentPushToken[planshet]")
    # qurilma boshqa hisobga o'tsa — token yangi egaga ko'chadi
    h2, uid2 = _tg_user(779)
    client.post("/api/auth/push", headers=h2, json={"token": "ExponentPushToken[planshet]"})
    with SessionLocal() as db:
        assert push_service.user_tokens(db, uid) == [] and push_service.user_tokens(db, uid2) == ["ExponentPushToken[planshet]"]


def test_webhook_rejects_wrong_or_missing_secret(client, monkeypatch):
    _configure(monkeypatch)
    assert client.post("/api/telegram/webhook", json={}).status_code == 403
    assert client.post("/api/telegram/webhook", headers={"X-Telegram-Bot-Api-Secret-Token": "bad"}, json={}).status_code == 403
    monkeypatch.setattr(settings, "telegram_webhook_secret", "")
    assert client.post("/api/telegram/webhook", headers=SECRET, json={}).status_code == 403


def test_unverified_email_never_becomes_super_admin_or_courier(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_emails", "boss@example.test")
    monkeypatch.setattr(settings, "kuryer_emails", "boss@example.test")
    headers, _ = _register(client, "boss@example.test")
    assert client.get("/api/super-admin/reports", headers=headers).status_code == 403
    assert client.get("/api/courier/orders", headers=headers).status_code == 403
    assert client.get("/api/auth/me", headers=headers).json()["roles"] == ["mijoz"]


def _order(client, headers, pid, **body):
    payload = {"items": [{"product_id": pid, "soni": 1}], "yetkazish_turi": "kuryer", "manzil": "x"}
    payload.update(body)
    return client.post("/api/checkout", headers=headers, json=payload)


def test_complaint_flow(client, yetkazish, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777)
    buyer, _ = _tg_user(1)
    other, _ = _tg_user(2)
    _, pid = _store()
    oid = _order(client, buyer, pid).json()["buyurtmalar"][0]["id"]
    assert client.post("/api/shikoyat", headers=other, json={"order_id": oid, "matn": "yomon"}).status_code == 404
    created = client.post("/api/shikoyat", headers=buyer, json={"order_id": oid, "matn": "Tovar kech keldi"})
    assert created.status_code == 200
    cid = created.json()["id"]
    assert len(client.get("/api/super-admin/complaints", headers=boss).json()) == 1
    assert client.get("/api/super-admin/complaints", headers=buyer).status_code == 403
    client.post(f"/api/super-admin/complaints/{cid}/reply", headers=boss, json={"admin_javobi": "Uzr so'raymiz"})
    mine = client.get("/api/shikoyat", headers=buyer).json()
    assert mine[0]["holat"] == "hal_qilindi" and mine[0]["admin_javobi"] == "Uzr so'raymiz"


def test_platform_delivery_uses_zone_price_and_courier_filters(client, yetkazish, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777)
    buyer, _ = _tg_user(1)
    courier, _ = _tg_user(5, is_kuryer=True)
    sid, pid = _store(kuryer_narxi=20)
    zone_id = client.post("/api/super-admin/zones", headers=boss, json={
        "hudud_nomi": "Markaz", "boshlanish_soati": "14:00", "narx": 35}).json()["id"]
    client.post("/api/super-admin/platform-setting", headers=boss, params={"faqat_platforma_kuryeri": "true"})

    assert _order(client, buyer, pid).status_code == 400  # zone is required
    o = _order(client, buyer, pid, hudud_id=zone_id).json()["buyurtmalar"][0]
    assert o["oldindan_summa"] == 50 + 35 and o["qoldiq_summa"] == 50  # 50% of 100 + zone price

    with SessionLocal() as db:
        order = db.get(Order, o["id"]); order.tolov_holati = "tasdiqlandi"; order.holat = "yangi"; db.commit()
    assert len(client.get("/api/courier/orders", headers=courier, params={"hudud_id": zone_id}).json()) == 1
    assert client.get("/api/courier/orders", headers=courier, params={"soat": "09:00"}).json() == []
    assert client.post(f"/api/courier/orders/{o['id']}/take", headers=courier).status_code == 200


def test_store_delivering_itself_is_not_offered_to_couriers(client, yetkazish):
    buyer, _ = _tg_user(1)
    courier, _ = _tg_user(5, is_kuryer=True)
    _, pid = _store()
    o = _order(client, buyer, pid).json()["buyurtmalar"][0]
    with SessionLocal() as db:
        order = db.get(Order, o["id"]); order.tolov_holati = "tasdiqlandi"; order.holat = "yangi"; db.commit()
    assert client.get("/api/courier/orders", headers=courier).json() == []
    assert client.post(f"/api/courier/orders/{o['id']}/take", headers=courier).status_code == 400


def test_seller_panel_orders_handover_and_payment_methods(client):
    seller, seller_id = _tg_user(10, "Seller")
    buyer, _ = _tg_user(1)
    stranger, _ = _tg_user(2)
    methods = [{"turi": "karta", "nomi": "Optima", "qiymat": "9999"}]
    sid, pid = _store(admin_ids=[seller_id], tolov_usullari=methods)
    o = _order(client, buyer, pid, yetkazish_turi="pickup").json()["buyurtmalar"][0]

    assert client.get(f"/api/orders/{o['id']}/tolov-usullari", headers=buyer).json()["tolov_usullari"] == methods
    assert client.get(f"/api/orders/{o['id']}/tolov-usullari", headers=stranger).status_code == 404

    listed = client.get(f"/api/admin/stores/{sid}/orders", headers=seller).json()
    assert [x["id"] for x in listed] == [o["id"]]
    assert client.get(f"/api/admin/stores/{sid}/orders", headers=stranger).status_code == 403
    assert [s["id"] for s in client.get("/api/admin/stores", headers=seller).json()] == [sid]

    with SessionLocal() as db:
        order = db.get(Order, o["id"]); order.tolov_holati = "tasdiqlandi"; order.holat = "yangi"; db.commit()
    assert client.post(f"/api/admin/orders/{o['id']}/accept", headers=seller).status_code == 200
    assert client.post(f"/api/admin/orders/{o['id']}/delivered", headers=seller).json()["holat"] == "topshirildi"


def test_seller_zones_crud_and_checkout_requires_zone(client, yetkazish):
    seller, seller_id = _tg_user(10)
    buyer, _ = _tg_user(1)
    sid, pid = _store(admin_ids=[seller_id], kuryer_narxi=20)
    zid = client.post(f"/api/admin/stores/{sid}/zones", headers=seller, json={"hudud_nomi": "A", "narx": 15}).json()["id"]
    assert _order(client, buyer, pid).status_code == 400
    o = _order(client, buyer, pid, hudud_id=zid).json()["buyurtmalar"][0]
    assert o["oldindan_summa"] == 50 + 15
    assert client.delete(f"/api/admin/zones/{zid}", headers=seller).status_code == 200


def test_public_tariffs_and_super_admin_tariff_crud(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777)
    tid = client.post("/api/super-admin/tariffs", headers=boss, json={"turi": "lite", "nomi": "Lite", "mahsulot_limiti": 10, "oylik_narx": 100}).json()["id"]
    assert [t["nomi"] for t in client.get("/api/tariflar").json()] == ["Lite"]
    client.patch(f"/api/super-admin/tariffs/{tid}", headers=boss, json={"faol": False})
    assert client.get("/api/tariflar").json() == []


def test_broadcast_and_admin_assignment(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_telegram_ids", "777")
    boss, _ = _tg_user(777)
    _, uid = _tg_user(3)
    sid, _ = _store()
    assert client.post("/api/super-admin/broadcast", headers=boss, json={"title": "t", "body": "b"}).json() == {"yuboriladi": 0}
    assert client.post(f"/api/super-admin/stores/{sid}/admins/{uid}", headers=boss).json()["admin_ids"] == [uid]
    assert client.delete(f"/api/super-admin/stores/{sid}/admins/{uid}", headers=boss).json()["admin_ids"] == []


def test_store_logotip_is_saved_and_listed(client):
    seller, seller_id = _tg_user(10)
    stranger, _ = _tg_user(2)
    sid, _ = _store(admin_ids=[seller_id], logo="/media/rasm.jpg")
    lite_sid, _ = _store(tarif_turi="lite")
    body = {"logotip": "/media/logotip.png"}
    assert client.patch(f"/api/admin/stores/{sid}", headers=stranger, json=body).status_code == 403
    assert client.patch(f"/api/admin/stores/{sid}", headers=seller, json=body).status_code == 200

    detail = client.get(f"/api/stores/{sid}").json()
    assert (detail["logo"], detail["logotip"]) == ("/media/rasm.jpg", "/media/logotip.png")
    listed = {s["id"]: s for s in client.get("/api/stores").json()}
    assert listed[sid]["logotip"] == "/media/logotip.png"
    assert lite_sid not in listed  # katalog tepasida faqat Pro magazinlar


def test_cafe_list_shows_open_state_and_prep_time(client):
    sid, _ = _store(turi="kafe", tarif_turi="kafe", nomi="Kofe House", ochiq=False, tayyorlanish_vaqti=25)
    cafe = {s["id"]: s for s in client.get("/api/stores").json()}[sid]
    assert (cafe["nomi"], cafe["ochiq"], cafe["tayyorlanish_vaqti"]) == ("Kofe House", False, 25)


def test_me_shows_photo_and_store_subscription(client):
    from datetime import datetime, timedelta, timezone
    seller, seller_id = _tg_user(20)
    tugash = datetime.now(timezone.utc) + timedelta(days=30)
    sid, _ = _store(admin_ids=[seller_id], nomi="Zamon", tarif_turi="pro", obuna_muddati_tugashi=tugash)
    me = client.patch("/api/auth/me", headers=seller, json={"rasm_url": "/api/media/7"}).json()["user"]
    assert me["rasm_url"] == "/api/media/7"
    [obuna] = me["obunalar"]
    assert (obuna["store_id"], obuna["dokon_nomi"], obuna["tarif_turi"]) == (sid, "Zamon", "pro")
    assert obuna["tugash"].startswith(tugash.date().isoformat())
    buyer, _ = _tg_user(21)
    assert client.get("/api/auth/me", headers=buyer).json()["user"]["obunalar"] == []


def test_poll_result_is_repeatable_if_app_lost_the_answer(client, monkeypatch):
    """Android orqa fonda so'rovni uzsa — ilova qaytib so'raganda «eskirgan» emas, o'sha natija keladi."""
    from datetime import timedelta
    from backend.app.models import TelegramLogin
    _configure(monkeypatch)
    headers, uid = _register(client, "lost@example.test")
    token = client.post("/api/auth/telegram/link/start", headers=headers).json()["token"]
    _confirm(client, token, tg_id=880)
    first = client.post("/api/auth/telegram/poll", json={"token": token}).json()
    again = client.post("/api/auth/telegram/poll", json={"token": token})
    assert again.status_code == 200 and again.json()["holat"] == "tasdiqlandi"
    assert again.json()["user"]["id"] == first["user"]["id"] == uid and again.json()["user"]["telegram_id"] == 880
    # foydalanuvchi Telegram'da 5 daqiqadan ko'p yursa ham tasdiqlangan kirish olinadi
    t2 = client.post("/api/auth/telegram/start").json()["token"]
    _confirm(client, t2, tg_id=881)
    with SessionLocal() as db:
        row = db.query(TelegramLogin).filter_by(token=t2).one()
        row.yaratilgan_vaqt = row.yaratilgan_vaqt - timedelta(minutes=8)
        db.commit()
    assert client.post("/api/auth/telegram/poll", json={"token": t2}).json()["holat"] == "tasdiqlandi"
    # tasdiqlanmagan eski havola esa eskirgan
    t3 = client.post("/api/auth/telegram/start").json()["token"]
    with SessionLocal() as db:
        row = db.query(TelegramLogin).filter_by(token=t3).one()
        row.yaratilgan_vaqt = row.yaratilgan_vaqt - timedelta(minutes=8)
        db.commit()
    assert client.post("/api/auth/telegram/poll", json={"token": t3}).status_code == 410
