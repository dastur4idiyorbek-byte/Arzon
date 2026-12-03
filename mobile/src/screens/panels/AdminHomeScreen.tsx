/**
 * Do'kon paneli. Obuna tugagan (yoki do'kon to'xtatilgan) bo'lsa panel qulflanadi va
 * «Obunani yangilash» / «Pro ga o'tish» ko'rsatiladi.
 * Backend: GET /api/admin/stores.
 */
import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../../api";
import { colors, radius, spacing, font } from "../../theme";
import { Screen, Loader, Empty, Card } from "./PanelUI";
import { PanelHome, PanelBolim } from "./PanelHome";
import { PrimaryButton, Badge, sana } from "../../ui/Form";
import { AdminStore, obunaTugagan } from "./useStore";

export default function AdminHomeScreen({ navigation }: any) {
  const [stores, setStores] = useState<AdminStore[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { ok, data } = await api<AdminStore[]>("/api/admin/stores");
    const list = ok && Array.isArray(data) ? data : [];
    setStores(list);
    setSel((cur) => cur ?? (list[0]?.id ?? null));
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <Loader />;
  if (!stores.length) return <Empty text="Sizga biriktirilgan do'kon yo'q." />;
  const store = stores.find((x) => x.id === sel) || stores[0];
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

  const bolimlar: PanelBolim[] = [
    { key: "AdminProfile", label: "Do'kon profili", izoh: kafe ? "Rasm, manzil, ochiq/yopiq, tayyorlanish vaqti" : "1:1 rasm, boshqaruvchi, manzil, GPS, ish vaqti", icon: "storefront-outline", rang: colors.store },
    { key: "AdminPayments", label: "Mening to'lov usullarim", izoh: "Karta, telefon, QR rasm", icon: "card-outline", rang: colors.gold },
    { key: "AdminDelivery", label: "Yetkazish sozlamasi", izoh: "O'zim yetkazaman yoki ARZON kuryeri", icon: "bicycle-outline", rang: colors.info },
    { key: "AdminProducts", label: kafe ? "Taomlar" : "Mahsulotlar", izoh: "Qo'shish, tahrirlash, o'chirish", icon: "cube-outline", rang: colors.brand },
    { key: "AdminOrders", label: "Buyurtmalar", izoh: "Chek, AI xulosa, qabul qilish", icon: "receipt-outline", rang: colors.store },
    { key: "AdminVerify", label: "Punktda kod tekshirish", izoh: "Mijoz kodini tasdiqlash", icon: "key-outline", rang: colors.info },
    { key: "AdminPickups", label: "Punktlar", izoh: "Olib ketish punktlari (rasm + GPS)", icon: "location-outline", rang: colors.brand },
    { key: "AdminPromo", label: "Promo kodlar", izoh: "Yaratish, ro'yxat, o'chirish", icon: "pricetag-outline", rang: colors.sale },
    { key: "AdminStats", label: "Statistika", izoh: "Buyurtmalar va tushum", icon: "stats-chart-outline", rang: colors.info },
  ];

  return (
    <View style={{ flex: 1 }}>
      {picker}
      <View style={s.status}>
        <Badge text={`${store.tarif_turi.toUpperCase()} tarif`} tone="info" />
        <Text style={s.muted}>Obuna: {sana(store.obuna_tugashi)} gacha</Text>
      </View>
      <PanelHome sarlavha={`🛠 ${store.nomi}`} bolimlar={bolimlar}
        onSelect={(key) => navigation.navigate(key, { storeId: store.id, store, storeNomi: store.nomi })} />
    </View>
  );
}

const s = StyleSheet.create({
  picker: { flexDirection: "row", flexWrap: "wrap", gap: 8, padding: spacing.lg, paddingBottom: 0, backgroundColor: colors.bgSoft },
  pill: { paddingHorizontal: 14, height: 36, borderRadius: radius.pill, backgroundColor: colors.secondaryBg, justifyContent: "center" },
  pillOn: { backgroundColor: colors.store },
  pillText: { fontWeight: "700", color: colors.textMuted },
  status: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: spacing.lg, paddingTop: spacing.md, backgroundColor: colors.bgSoft },
  h2: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginTop: 6, textAlign: "center" },
  muted: { color: colors.textMuted, fontSize: font.small, textAlign: "center", marginTop: 6 },
});
