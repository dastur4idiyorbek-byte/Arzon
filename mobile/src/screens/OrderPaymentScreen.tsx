/**
 * Buyurtma to'lovi: sotuvchining O'Z to'lov usullari ko'rsatiladi, mijoz aniq `oldindan_summa`
 * ni o'tkazib, chek rasmini yuklaydi.
 * Backend: GET /api/orders/{id}/tolov-usullari, POST /api/orders/{id}/chek (multipart: chek).
 */
import React, { useCallback, useState } from "react";
import { View, StyleSheet, TouchableOpacity, Image, Alert, ScrollView } from "react-native";
import { Text } from "../ui/Matn";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "../ui/Ikonka";
import * as Clipboard from "expo-clipboard";
import { api, money, xatoMatni } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { Order, TolovUsuli, toliqUrl } from "../types";
import { BuyurtmaYoli } from "../ui/BuyurtmaYoli";
import { Tovarlar, Hisob } from "../ui/BuyurtmaTarkibi";
import { Loader } from "./panels/PanelUI";
import { pickImage, uploadChek, Picked } from "../upload";
import { PrimaryButton } from "../ui/Form";

function usulIcon(turi: string): keyof typeof Ionicons.glyphMap {
  const t = (turi || "").toLowerCase();
  if (t.includes("crypto") || t.includes("kripto")) return "logo-bitcoin";
  if (t.includes("naqd")) return "cash-outline";
  if (t.includes("bank")) return "business-outline";
  return "card-outline";
}

export default function OrderPaymentScreen({ route, navigation }: any) {
  const orderId: number = route.params?.orderId;
  const [summa, setSumma] = useState<number>(Number(route.params?.summa || 0));
  const [usullar, setUsullar] = useState<TolovUsuli[]>([]);
  const [tanlangan, setTanlangan] = useState<number>(0);
  const [chek, setChek] = useState<Picked | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [buyurtma, setBuyurtma] = useState<Order | null>(null);

  const load = useCallback(async () => {
    const { ok, data } = await api<{ oldindan_summa: number; tolov_usullari: TolovUsuli[] }>(`/api/orders/${orderId}/tolov-usullari`);
    if (ok && data) {
      setSumma(Number(data.oldindan_summa));
      setUsullar((data.tolov_usullari || []).filter((x) => x.faol !== false));
    }
    // Nima uchun to'layotgani: buyurtma tarkibi va hisob.
    const b = await api<Order[]>("/api/orders");
    if (b.ok && Array.isArray(b.data)) setBuyurtma(b.data.find((x) => x.id === orderId) || null);
    setLoading(false);
  }, [orderId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function nusxa(matn: string) {
    await Clipboard.setStringAsync(matn);
    Alert.alert("✅ Nusxalandi", matn);
  }

  async function yubor() {
    if (!chek) return Alert.alert("Chek", "Avval chek rasmini yuklang.");
    setBusy(true);
    const r = await uploadChek(`/api/orders/${orderId}/chek`, chek);
    setBusy(false);
    if (r.ok) {
      Alert.alert("✅ Chek yuborildi",
        "Sotuvchi to'lovni tekshiradi. Tasdiqlangach buyurtma kodingiz beriladi va sizga bildirishnoma keladi.",
        [{ text: "OK", onPress: () => navigation.navigate("Main", { screen: "Buyurtmalar" }) }]);
    } else {
      Alert.alert("Xatolik", xatoMatni(r.status, r.data));
    }
  }

  if (loading) return <Loader />;
  const u = usullar[tanlangan];

  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
      {!!buyurtma && (
        <View style={s.buyurtma}>
          <Text style={s.buyurtmaSarlavha}>{buyurtma.store_nomi || "Do'kon"} · Buyurtma #{buyurtma.id}</Text>
          <View style={{ marginHorizontal: -6, marginVertical: 6 }}><BuyurtmaYoli o={buyurtma} /></View>
          <Tovarlar o={buyurtma} navigation={navigation} />
          <Hisob o={buyurtma} />
        </View>
      )}
      <View style={s.summaCard}>
        <Text style={s.summaLabel}>Hozir o'tkaziladigan summa</Text>
        <Text style={s.summaVal}>{money(summa)} som</Text>
        <Text style={s.kod}>🔒 Buyurtma kodi to'lov tasdiqlangach beriladi</Text>
      </View>

      <Text style={s.step}>1. Sotuvchining to'lov usuli</Text>
      {usullar.length === 0 ? (
        <View style={s.warn}><Text style={s.warnText}>Sotuvchi hali to'lov usullarini kiritmagan. Keyinroq urinib ko'ring yoki sotuvchi bilan bog'laning.</Text></View>
      ) : (
        <View style={{ gap: 8 }}>
          {usullar.map((x, i) => (
            <TouchableOpacity key={`${x.turi}-${i}`} onPress={() => setTanlangan(i)} style={[s.usul, i === tanlangan && s.usulOn]} activeOpacity={0.85}>
              <Ionicons name={usulIcon(x.turi)} size={18} color={i === tanlangan ? colors.brand : colors.textMuted} />
              <Text style={[s.usulNomi, i === tanlangan && { color: colors.brand }]}>{x.nomi}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {!!u && (
        <View style={s.karta}>
          <Text style={s.kartaLabel}>Shu raqamga o'tkazing:</Text>
          {!!u.qiymat && (
            <TouchableOpacity style={s.kartaRow} onPress={() => nusxa(u.qiymat!)}>
              <Text style={s.kartaNum} selectable>{u.qiymat}</Text>
              <Ionicons name="copy-outline" size={20} color={colors.brand} />
            </TouchableOpacity>
          )}
          {!!u.egasi && <Text style={s.egasi}>👤 {u.egasi}</Text>}
          {!!u.qr_rasm_url && <Image source={{ uri: toliqUrl(u.qr_rasm_url) || "" }} style={s.qr} resizeMode="contain" />}
        </View>
      )}

      <Text style={s.step}>2. Chek rasmini yuklang</Text>
      {chek ? (
        <View>
          <Image source={{ uri: chek.uri }} style={s.chek} resizeMode="cover" />
          <TouchableOpacity style={{ alignSelf: "center", padding: 8 }} onPress={() => setChek(null)}>
            <Text style={{ color: colors.sale, fontWeight: "700" }}>✕ Boshqa rasm tanlash</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <TouchableOpacity style={s.rasmBtn} onPress={async () => setChek(await pickImage(true))}>
            <Ionicons name="camera-outline" size={24} color={colors.brand} /><Text style={s.rasmText}>Suratga olish</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.rasmBtn} onPress={async () => setChek(await pickImage(false))}>
            <Ionicons name="images-outline" size={24} color={colors.brand} /><Text style={s.rasmText}>Galereyadan</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={{ marginTop: spacing.xl }}>
        <PrimaryButton label="Chekni yuborish" onPress={yubor} busy={busy} disabled={!chek} />
      </View>
      <Text style={s.eslatma}>Chekni keyinroq ham «Buyurtmalar» bo'limidan yuklashingiz mumkin.</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  buyurtma: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.md, ...border.hair },
  buyurtmaSarlavha: { fontWeight: "900", color: colors.text, fontSize: font.h3 },
  summaCard: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: spacing.lg, alignItems: "center", gap: 4, ...border.hair },
  summaLabel: { color: colors.textMuted, fontSize: font.small },
  summaVal: { fontSize: 32, fontWeight: "900", color: colors.gold },
  kod: { color: colors.textMuted, fontSize: font.small },
  step: { fontWeight: "800", color: colors.text, fontSize: font.h2, marginTop: spacing.xl, marginBottom: 10 },
  warn: { backgroundColor: colors.saleSoft, borderRadius: radius.md, padding: 14 },
  warnText: { color: colors.sale, fontWeight: "600" },
  usul: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: colors.bg, ...border.hair },
  usulOn: { borderColor: colors.brand, borderWidth: 1.5, backgroundColor: colors.brandSoft },
  usulNomi: { fontWeight: "700", color: colors.textMuted, fontSize: font.body },
  karta: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 16, marginTop: 12, gap: 6, ...border.hair },
  kartaLabel: { color: colors.textMuted, fontSize: font.tiny },
  kartaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  kartaNum: { flex: 1, fontSize: 19, fontWeight: "800", color: colors.text, letterSpacing: 1 },
  egasi: { color: colors.store, fontWeight: "600" },
  qr: { width: "100%", height: 180, marginTop: 8, borderRadius: radius.sm },
  rasmBtn: { flex: 1, alignItems: "center", gap: 6, paddingVertical: 22, borderWidth: 1.5, borderColor: colors.brand, borderStyle: "dashed", borderRadius: radius.md },
  rasmText: { color: colors.brand, fontWeight: "700" },
  chek: { width: "100%", height: 240, borderRadius: radius.md, backgroundColor: colors.secondaryBg },
  eslatma: { color: colors.textMuted, fontSize: font.tiny, textAlign: "center", marginTop: 12 },
});
