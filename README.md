# ARZON 2.0

Ko‘p sotuvchili onlayn savdo platformasi uchun FastAPI backend va React Native (Expo) ilova.

## Asosiy tuzilmalar

- `backend/app/main.py` — FastAPI kirish nuqtasi
- `backend/app/models.py` — SQLAlchemy modellari
- `backend/app/routers/` — autentifikatsiya, katalog, buyurtmalar, admin, kuryer va media API’lari
- `backend/app/services/` — autentifikatsiya, push-bildirishnoma va kunlik vazifalar
- `mobile/` — React Native ilova

## Ishga tushirish

```bash
python -m pip install -r requirements.txt
uvicorn app.main:app --app-dir backend --reload
```

Testlar:

```bash
python -m pytest backend/tests -v
```

## Telegram orqali kirish (sozlash)

1. @BotFather da bot yarating, token va username oling.
2. Render'da `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` (uzun tasodifiy qator), `PUBLIC_BASE_URL`, `SUPER_ADMIN_TELEGRAM_IDS` o'zgaruvchilarini kiriting.
3. Backend ishga tushganda webhook o'zi ulanadi.
4. Ilova `POST /api/auth/telegram/start` dan havola oladi, foydalanuvchi botda «📱 Raqamni ulashish» tugmasini bosadi (faqat o'z kontakti qabul qilinadi), ilova `POST /api/auth/telegram/poll` ni so'rab turadi va tokenni oladi. Telegram tasdiqlagan raqam `tel` ga yoziladi (`tel_tasdiqlangan=True`). SMS/WhatsApp kerak emas — bepul.
5. Email/Google bilan kirgan hisobga Telegram profil bo'limida ulanadi: `POST /api/auth/telegram/link/start` (keyin xuddi shu `/poll`).
6. Sotuvchi bo'lish (Lite/Pro obuna arizasi) faqat Telegram ulangan hisob bilan mumkin — aks holda `403`.

## Muhim holatlar

- Super-admin ro‘li `SUPER_ADMIN_TELEGRAM_IDS` orqali belgilanadi (email orqali faqat Google/Apple bilan kirilganda).
- Kuryer ro‘li `is_kuryer=True`, `KURYER_TELEGRAM_IDS` yoki tasdiqlangan email orqali beriladi.
- Mijoz buyurtmani o‘zi bekor qila olmaydi (boshlanishda ataylab o‘chirilgan).
- Parolni emailga tiklash hali ulanmagan.
- `demo_tozalash.py` ARZON 2.0 da bekor qilingan eski demo-tozalash skriptidir.
