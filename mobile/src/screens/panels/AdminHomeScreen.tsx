/**
 * Magazin (Oshxona) boshqaruvi — sotuvchi arizasi tasdiqlangach profildagi «Sotuvchi bo'lish»
 * o'rnida turadigan bo'lim. Tepada do'kon kartochkasi (rasm, logotip, nom, tarif, necha kun qoldi,
 * tovarlar soni, yangi buyurtmalar), pastda «Kundalik ish» bo'limlari. Kam ishlatiladigan «Sozlamalar»
 * (profil, to'lov usullari, yetkazish, punktlar, promo kodlar) — tepada o'ngdagi ☰ menyuda.
 * Obuna tugagan (yoki do'kon to'xtatilgan) bo'lsa panel qulflanadi va
 * «Obunani yangilash» / «Pro ga o'tish» ko'rsatiladi.
 * Backend: GET /api/admin/stores.
 */
import React, { useCallback, useLayoutEffect, useState } from "react";
import { View, StyleSheet, TouchableOpacity, ScrollView, Modal } from "react-native";
import { Text } from "../../ui/Matn";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "../../ui/Ikonka";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../../api";
import { colors, radius, spacing, font, border, shadow, tracking } from "../../theme";
import { Screen, Loader, Empty, Card } from "./PanelUI";
import { BolimKarta, PanelBolim } from "./PanelHome";
import { PrimaryButton, sana } from "../../ui/Form";
import { DokonLogotip, DokonRasmi } from "../../ui/StoreLogo";
import { qolganKun } from "../ProfileScreen";
import { AdminStore, obunaTugagan } from "./useStore";
import { useYetkazish } from "../../sozlamalar";

export default function AdminHomeScreen({ navigation }: any) {
  const [stores, setStores] = useState<AdminStore[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState(false);
  const insets = useSafeAreaInsets();
  const yetkazish = useYetkazish();

  const load = useCallback(async () => {
    const { ok, data } = await api<AdminStore[]>("/api/admin/stores");
    const list = ok && Array.isArray(data) ? data : [];
    setStores(list);
    setSel((cur) => cur ?? (list[0]?.id ?? null));
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Sarlavha do'kon turiga qarab: «Magazin boshqaruvi» yoki «Oshxona boshqaruvi».
  const tanlangan = stores.find((x) => x.id === sel) || stores[0];
  const menyuBor = !!tanlangan && !obunaTugagan(tanlangan);
  useLayoutEffect(() => {
    navigation.setOptions({
      title: tanlangan?.turi === "kafe" ? "Oshxona boshqaruvi" : "Magazin boshqaruvi",
      headerRight: menyuBor ? () => (
        <TouchableOpacity onPress={() => setMenu(true)} style={s.menuBtn} hitSlop={8}>
          <Ionicons name="menu" size={22} color={colors.text} />
        </TouchableOpacity>
      ) : undefined,
    });
  }, [navigation, tanlangan?.turi, menyuBor]);

  if (loading) return <Loader />;
  if (!stores.length) return <Empty text="Sizga biriktirilgan do'kon yo'q." />;
  const store = tanlangan;
  const kafe = store.turi === "kafe";
  const lock = obunaTugagan(store);

  const picker = stores.length > 1 && (
    <View style={s.picker}>
      {stores.map((x) => (
        <TouchableOpacity key={x.id} onPress={() => setSel(x.id)} style={[s.pill, x.id === store.id && s.pillOn]}>
          <Text style={[s.pillText, x.id === store.id && { color: "#fff" }]}>{x.nomi}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  if (lock) {
    return (
      <Screen style={{ backgroundColor: colors.bgSoft }}>
        {picker}
        <Card style={{ alignItems: "center", paddingVertical: 28 }}>
          <Text style={{ fontSize: 44 }}>🔒</Text>
          <Text style={s.h2}>{store.nomi}: panel qulflangan</Text>
          <Text style={s.muted}>
            {store.holat !== "faol" ? "Do'kon vaqtincha to'xtatilgan." : `Obuna muddati ${sana(store.obuna_tugashi)} da tugagan.`}
            {"\n"}Tovarlaringiz sotuvdan vaqtincha to'xtatilgan. Davom etish uchun obunani yangilang.
          </Text>
          <View style={{ height: 16 }} />
          <View style={{ alignSelf: "stretch", gap: 10 }}>
            <PrimaryButton label="Obunani yangilash" tone="store"
              onPress={() => navigation.navigate("BecomeSeller", { sorov_turi: "yangilash", tarif_turi: store.tarif_turi })} />
            {store.tarif_turi === "lite" && (
              <PrimaryButton label="⭐ Pro tarifga o'tish"
                onPress={() => navigation.navigate("BecomeSeller", { sorov_turi: "pro_otish", tarif_turi: "pro" })} />
            )}
          </View>
        </Card>
      </Screen>
    );
  }

  const kun = qolganKun(store.obuna_tugashi);
  const oz = kun != null && kun <= 3;
  const limit = store.mahsulot_limiti;
  const yangi = store.yangi_buyurtmalar || 0;
  const och = (key: string) => navigation.navigate(key, { storeId: store.id, store, storeNomi: store.nomi });

  const kundalik: PanelBolim[] = [
    { key: "AdminOrders", label: "Buyurtmalar", izoh: yangi ? `${yangi} ta buyurtma sizni kutmoqda${store.chek_kutmoqda ? ` (${store.chek_kutmoqda} ta chek)` : ""}` : "Chek, AI xulosa, qabul qilish", icon: "receipt-outline", rang: colors.store, son: yangi },
    { key: "AdminProducts", label: kafe ? "Taomlar" : "Tovarlar", izoh: "Qo'shish, tahrirlash, o'chirish", icon: "pricetags-outline", rang: colors.brand },
    { key: "AdminAksiya", label: "🎁 Aksiya", izoh: "Sovg'a kodlari: yopishtiring — xaridorlarga aralash chiqadi", icon: "gift-outline", rang: colors.sale },
    { key: "AdminVerify", label: "QR / kod tekshirish", izoh: "Mijoz QR kodini kamera bilan skaner qiling", icon: "qr-code-outline", rang: colors.info },
    { key: "AdminStats", label: "Statistika", izoh: "Buyurtmalar va tushum", icon: "stats-chart-outline", rang: colors.info },
  ];
  const sozlamalar: PanelBolim[] = [
    { key: "AdminProfile", label: kafe ? "Oshxona profili" : "Do'kon profili", izoh: kafe ? "Rasm, manzil, ochiq/yopiq, tayyorlanish vaqti" : "1:1 rasm, logotip, manzil, ish vaqti", icon: "storefront-outline", rang: colors.store },
    { key: "AdminPayments", label: "To'lov usullarim", izoh: "Karta, telefon, QR rasm", icon: "card-outline", rang: colors.gold },
    // Yetkazib berish platformada o'chiq bo'lsa bu sozlama yashirin — vaqti kelganda super-admin yoqadi.
    ...(yetkazish ? [{ key: "AdminDelivery", label: "Yetkazish", izoh: "O'zim yetkazaman yoki ARZON kuryeri", icon: "bicycle-outline", rang: colors.info } as PanelBolim] : []),
    { key: "AdminPickups", label: "Olib ketish punktlari", izoh: "Rasm va GPS bilan", icon: "location-outline", rang: colors.brand },
    { key: "AdminPromo", label: "Promo kodlar", izoh: "Yaratish, ro'yxat, o'chirish", icon: "pricetag-outline", rang: colors.sale },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bgSoft }} contentContainerStyle={s.ichi}>
      {picker}

      {/* Do'kon kartochkasi */}
      <View style={s.karta}>
        <View style={s.bosh}>
          <View>
            <DokonRasmi uri={store.logo} kafe={kafe} ikonka={26} style={s.rasm} />
            <DokonLogotip uri={store.logotip} nomi={store.nomi} size={30} halqa={2} style={s.logotip} />
          </View>
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={s.nomi} numberOfLines={2}>{store.nomi}</Text>
            <View style={s.yorliqlar}>
              <View style={[s.tarif, store.tarif_turi === "pro" && { backgroundColor: colors.brand }]}>
                <Text style={[s.tarifText, store.tarif_turi === "pro" && { color: "#fff" }]}>{store.tarif_turi.toUpperCase()}</Text>
              </View>
              <View style={[s.holat, { backgroundColor: store.ochiq ? colors.storeSoft : colors.secondaryBg }]}>
                <View style={[s.nuqta, { backgroundColor: store.ochiq ? colors.store : colors.textFaint }]} />
                <Text style={[s.holatText, { color: store.ochiq ? colors.store : colors.textMuted }]}>{store.ochiq ? "Ochiq" : "Yopiq"}</Text>
              </View>
            </View>
            {!!store.manzil && <Text style={s.manzil} numberOfLines={1}>{store.manzil}</Text>}
          </View>
        </View>

        <View style={s.raqamlar}>
          <Raqam qiymat={kun == null ? "∞" : String(kun)} izoh={kun == null ? "muddatsiz" : "kun qoldi"} qizil={oz} />
          <View style={s.ajrat} />
          <Raqam qiymat={limit ? `${store.mahsulot_soni ?? 0}/${limit}` : String(store.mahsulot_soni ?? 0)} izoh={kafe ? "taom" : "tovar"} />
          <View style={s.ajrat} />
          <Raqam qiymat={String(yangi)} izoh="yangi buyurtma" yashil={yangi > 0} />
        </View>
        {oz && (
          <TouchableOpacity style={s.ogoh} activeOpacity={0.8}
            onPress={() => navigation.navigate("BecomeSeller", { sorov_turi: "yangilash", tarif_turi: store.tarif_turi })}>
            <Ionicons name="time-outline" size={16} color={colors.sale} />
            <Text style={s.ogohText}>Obuna {sana(store.obuna_tugashi)} da tugaydi — yangilash</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.sale} />
          </TouchableOpacity>
        )}
      </View>

      {/* Zanjir uzilmasin: xaridor buyurtma bera olishi uchun nima yetishmayapti */}
      {!lock && !kafe && store.tarif_turi === "lite" && store.punktlar_soni === 0 && (
        <TouchableOpacity style={s.zanjir} onPress={() => och("AdminPickups")} activeOpacity={0.8}>
          <Ionicons name="location-outline" size={20} color={colors.sale} />
          <View style={{ flex: 1 }}>
            <Text style={s.zanjirSarlavha}>Olib ketish punkti yo'q — xaridorlar buyurtma bera olmaydi</Text>
            <Text style={s.zanjirIzoh}>Rasm va GPS bilan kamida bitta punkt qo'shing.</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.sale} />
        </TouchableOpacity>
      )}
      {!lock && (store.tolov_usullari || []).length === 0 && (
        <TouchableOpacity style={s.zanjir} onPress={() => och("AdminPayments")} activeOpacity={0.8}>
          <Ionicons name="card-outline" size={20} color={colors.sale} />
          <View style={{ flex: 1 }}>
            <Text style={s.zanjirSarlavha}>To'lov usuli kiritilmagan</Text>
            <Text style={s.zanjirIzoh}>Xaridor pulni qayerga o'tkazishni bilmaydi. Karta yoki telefon raqamini qo'shing.</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.sale} />
        </TouchableOpacity>
      )}

      <Text style={s.guruh}>Kundalik ish</Text>
      <View style={{ gap: spacing.sm }}>{kundalik.map((b) => <BolimKarta key={b.key} b={b} onPress={() => och(b.key)} />)}</View>

      <TouchableOpacity style={s.sozlamaQator} onPress={() => setMenu(true)} activeOpacity={0.7}>
        <Ionicons name="menu" size={18} color={colors.textMuted} />
        <Text style={s.sozlamaText}>Sozlamalar: profil, to'lov, yetkazish, punktlar, promo</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
      </TouchableOpacity>

      {/* ☰ Sozlamalar menyusi */}
      <Modal visible={menu} transparent animationType="slide" onRequestClose={() => setMenu(false)}>
        <View style={s.menuFon}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setMenu(false)} />
          <View style={[s.menuOyna, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
            <View style={s.tutqich} />
            <View style={s.menuBosh}>
              <Text style={s.menuSarlavha}>Sozlamalar</Text>
              <TouchableOpacity onPress={() => setMenu(false)} hitSlop={8}><Ionicons name="close" size={24} color={colors.textMuted} /></TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: spacing.sm }}>
              {sozlamalar.map((b) => <BolimKarta key={b.key} b={b} onPress={() => { setMenu(false); och(b.key); }} />)}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {store.tarif_turi === "lite" && (
        <TouchableOpacity style={s.pro} activeOpacity={0.85}
          onPress={() => navigation.navigate("BecomeSeller", { sorov_turi: "pro_otish", tarif_turi: "pro" })}>
          <Text style={{ fontSize: 22 }}>⭐</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.proSarlavha}>Pro tarifga o'ting</Text>
            <Text style={s.proIzoh}>Katalog tepasida o'z sahifangiz va ko'proq tovar</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.brand} />
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

function Raqam({ qiymat, izoh, qizil, yashil }: { qiymat: string; izoh: string; qizil?: boolean; yashil?: boolean }) {
  const rang = qizil ? colors.sale : yashil ? colors.store : colors.text;
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text style={[s.raqam, { color: rang }]} numberOfLines={1} adjustsFontSizeToFit>{qiymat}</Text>
      <Text style={s.raqamIzoh}>{izoh}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  zanjir: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: radius.md, marginTop: spacing.sm,
    backgroundColor: colors.saleSoft, borderWidth: 1, borderColor: colors.sale },
  zanjirSarlavha: { color: colors.text, fontWeight: "800", fontSize: font.small },
  zanjirIzoh: { color: colors.textMuted, fontSize: font.small, marginTop: 2 },
  ichi: { padding: spacing.lg, paddingBottom: spacing.xxl },
  picker: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: spacing.md },
  pill: { paddingHorizontal: 14, height: 36, borderRadius: radius.pill, backgroundColor: colors.secondaryBg, justifyContent: "center" },
  pillOn: { backgroundColor: colors.store },
  pillText: { fontWeight: "700", color: colors.textMuted },
  h2: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginTop: 6, textAlign: "center" },
  muted: { color: colors.textMuted, fontSize: font.small, textAlign: "center", marginTop: 6 },

  karta: { backgroundColor: colors.bg, borderRadius: 24, padding: spacing.lg, ...border.hair, ...shadow.sm },
  bosh: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  rasm: { width: 84, height: 84, borderRadius: 18 },
  logotip: { position: "absolute", right: -8, bottom: -8 },
  nomi: { fontSize: font.h2, fontWeight: "900", color: colors.text, letterSpacing: tracking.h1 },
  yorliqlar: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  tarif: { paddingHorizontal: 9, height: 22, borderRadius: radius.pill, backgroundColor: colors.secondaryBg, justifyContent: "center" },
  tarifText: { fontSize: 10.5, fontWeight: "900", letterSpacing: 0.6, color: colors.text },
  holat: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9, height: 22, borderRadius: radius.pill },
  nuqta: { width: 6, height: 6, borderRadius: 3 },
  holatText: { fontSize: 10.5, fontWeight: "800" },
  manzil: { color: colors.textMuted, fontSize: font.small },

  raqamlar: { flexDirection: "row", alignItems: "center", marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  ajrat: { width: 1, height: 30, backgroundColor: colors.lineSoft },
  raqam: { fontSize: 22, fontWeight: "900", letterSpacing: tracking.hero },
  raqamIzoh: { fontSize: font.tiny, fontWeight: "700", color: colors.textMuted, marginTop: 1 },
  ogoh: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.md, padding: 10, borderRadius: 14, backgroundColor: colors.sale + "12" },
  ogohText: { flex: 1, color: colors.sale, fontWeight: "800", fontSize: font.small },

  menuBtn: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.secondaryBg },
  sozlamaQator: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.lg, paddingVertical: 12, paddingHorizontal: spacing.md, borderRadius: 14, backgroundColor: colors.bg, ...border.hair },
  sozlamaText: { flex: 1, color: colors.textMuted, fontWeight: "700", fontSize: font.small },
  menuFon: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)" },
  menuOyna: { maxHeight: "80%", backgroundColor: colors.bgSoft, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  tutqich: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: spacing.md },
  menuBosh: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.md },
  menuSarlavha: { fontSize: font.h2, fontWeight: "900", color: colors.text },
  guruh: { fontSize: font.small, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.6, textTransform: "uppercase", marginTop: spacing.xl, marginBottom: spacing.sm, marginLeft: 4 },
  pro: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: spacing.xl, padding: spacing.lg, borderRadius: 20, backgroundColor: colors.brandSoft },
  proSarlavha: { fontWeight: "900", color: colors.brand, fontSize: font.body },
  proIzoh: { color: colors.textMuted, fontSize: font.small, marginTop: 1 },
});
