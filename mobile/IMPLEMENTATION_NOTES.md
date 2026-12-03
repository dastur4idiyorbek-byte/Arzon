# ARZON 2.0 — mobil ilova yangilanishi

## Amalga oshirilgan ishlar
- Mehmon rejimi: ilova katalogdan ochiladi; savatga mahsulot qo‘shish mumkin, buyurtma va profilning himoyalangan amallari Telegram kirishini so‘raydi.
- Telegram bot orqali kirish `/api/auth/telegram/start` va `/api/auth/telegram/poll` endpointlariga moslandi.
- Pastki navigatsiya: Katalog, Taomlar, Savat, Buyurtmalar, Profil.
- Pro do‘konlar lentasi, do‘kon tafsilotlari, kategoriya/holat filtrlari va narx bo‘yicha saralash qo‘shildi.
- Kafe menyusi, ochiq/yopiq holati, porsiya, tayyorlanish va stop-list ko‘rsatkichlari qo‘shildi.
- Mahsulot sahifasida holat va nuqson izohi ko‘rsatiladi; to‘xtatilgan/tugagan/yopiq do‘kon mahsulotini savatga qo‘shish bloklanadi.
- Profil sahifasi, ism/telefonni tahrirlash, ARZON ID ulashish, qoidalar va sotuvchi arizasi qo‘shildi.
- Sotuvchi arizasida tarif, pasport oldi/orqasi, pasport bilan selfi, do‘kon rasmi va to‘lov cheki yuklanadi.
- Savatda qoidalarni tasdiqlash, GPS koordinatalarini olish va hudud/vaqt tanlash qo‘shildi. Kafe buyurtmasi backend belgilaganidek olib ketish va 100% oldindan to‘lov oqimiga yuboriladi.
- Buyurtma to‘lovi endi aynan buyurtmaga tegishli do‘konning `tolov_usullari` ro‘yxatini oladi va `oldindan_summa` miqdorini ko‘rsatadi.
- Admin paneli backenddagi mavjud endpointlarga moslandi: do‘kon sozlamalari, mahsulotlar, buyurtmalar, promo, yetkazish hududlari va olib ketish punktlari.
- Superadmin panelida arizalar, do‘kon holati, shikoyatlar, tariflar, platforma to‘lov usullari, hududlar va push e’lonlari bor.
- Kuryer panelida buyurtmani olish, yetkazish/rad etish va Google/Yandex xaritalari qo‘shildi.
- ACOM coin/balans interfeysi, eski moliya/menejer panellari va admin pul yechish ekrani olib tashlandi.
- Admin buyurtmalar ro‘yxatida buyurtmani bekor qilish tugmasi yo‘q; foydalanuvchini admin qilish/olib tashlash boshqaruvi ham UI’ga kiritilmagan.

## Backend o‘zgartirilmagan
Mobil ilova mavjud FastAPI endpointlari va maydonlariga moslandi. Backend fayllariga o‘zgartirish kiritilmadi.

## Backendda yetishmayotgan imkoniyatlar
Quyidagi funksiyalar uchun hozirgi backendda kerakli public/management endpoint yo‘q; ilova ularni soxta API bilan taqlid qilmaydi:
1. Xaridor uchun Lite olib ketish punktlarini ko‘rsatadigan ommaviy endpoint yo‘q. Admin punkt yaratishi mumkin, lekin xaridor checkoutda punktni tanlay olmaydi.
2. Kuryerning o‘ziga biriktirilgan buyurtmalarini qayta olish endpointi yo‘q. `GET /api/courier/orders` faqat hali olinmagan buyurtmalarni qaytaradi. Qabul qilingan buyurtma ilova ochiq turgan sessiyada saqlanadi; ilova qayta ishga tushganda serverdan tiklab bo‘lmaydi.
3. Kuryer buyurtma javobida mijoz telefon raqami berilmaydi.
4. Mijozning bajarilgan buyurtmalarini o‘chirish endpointi yo‘q.
5. Olib ketish punktida maxsus kodni tekshirish endpointi yo‘q.
6. Bitta checkout so‘rovida turli do‘konlar uchun alohida yetkazish rejimi/hudud tanlash maydoni yo‘q. Shu sababli mobil savat hozir bitta do‘kon mahsulotlarini bir buyurtmada rasmiylashtiradi.
7. Buyurtmalar ro‘yxati endpointi `hudud_nomi`, `yetkazish_vaqti`, chek URL’i kabi ayrim tafsilotlarni qaytarmaydi; mavjud javobdan tashqari qiymatlar uydirilmagan.
8. Superadmin uchun do‘konni butunlay o‘chirish va kuryerni aniq buyurtmaga biriktirish endpointlari yo‘q.

GPS manzilini matnga aylantirish qurilmaning `expo-location` reverse-geocoding funksiyasi bilan bajariladi; backendda `/api/reverse-geocode` endpointi mavjud emas.

## Tekshiruv holati
- JSON konfiguratsiya fayllari tekshirildi.
- TypeScript/TSX fayllari transpile sintaksis tekshiruvidan o‘tdi.
- To‘liq `npx tsc --noEmit` tekshiruvini bajarish uchun `node_modules` kerak. Bu muhitda npm registry ulanishi vaqt tugashi bilan yakunlangani sababli dependency o‘rnatilmadi va to‘liq TypeScript typecheck tasdiqlanmadi.
- Backend o‘zgarmagan; backend testlari qayta yozilmadi.
