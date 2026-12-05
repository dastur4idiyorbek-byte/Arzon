/**
 * Kuryer paneli: hudud va soat oralig'i bo'yicha buyurtmalar, Google/Yandex xarita,
 * «Olish», «Topshirdim» va «Mijoz rad etdi (50% qaytadi)».
 * Backend: GET /api/courier/zones, GET /api/courier/orders?hudud_id&soat,
 *   POST /api/courier/orders/{id}/take | delivered | mijoz-rad-etdi.
 * Eslatma: backend olingan buyurtmalarni qayta ro'yxatlamaydi, shuning uchun
 * kuryer olgan buyurtmalar qurilmada (SecureStore) saqlanadi.
 */
import React, { useCallback, useState } from "react";
import { View, StyleSheet, Alert, RefreshControl, ScrollView } from "react-native";
import { Text } from "../../ui/Matn";
import { useFocusEffect } from "@react-navigation/native";
import * as SecureStore from "expo-secure-store";
import { api, money, xatoMatni } from "../../api";
import { colors, radius, spacing, font, border } from "../../theme";
import { Hudud } from "../../types";
import { googleMapsUrl, yandexMapsUrl, openUrl } from "../../maps";
import { Loader, Empty, Btn } from "./PanelUI";
import { Chips, Badge } from "../../ui/Form";

type KOrder = {
  id: number; store_id: number; user_id: number; jami_narx: number; manzil: string | null;
  lokatsiya_lat: number | null; lokatsiya_lng: number | null; holat: string;
  oldindan_summa: number; qoldiq_summa: number; hudud_id: number | null; hudud_nomi: string | null;
  boshlanish_soati: string | null;
};

const KEY = "arzon_kuryer_orders";

async function mineOqi(): Promise<KOrder[]> {
  try { const t = await SecureStore.getItemAsync(KEY); return t ? JSON.parse(t) : []; } catch { return []; }
}
async function mineYoz(list: KOrder[]) {
  try { await SecureStore.setItemAsync(KEY, JSON.stringify(list.slice(0, 40))); } catch { /* e'tiborsiz */ }
}

export default function KuryerHomeScreen() {
  const [zones, setZones] = useState<Hudud[]>([]);
  const [orders, setOrders] = useState<KOrder[]>([]);
  const [mine, setMine] = useState<KOrder[]>([]);
  const [hudud, setHudud] = useState("all");
  const [soat, setSoat] = useState("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [z, o, m] = await Promise.all([
      api<Hudud[]>("/api/courier/zones"),
      api<KOrder[]>(`/api/courier/orders${hudud !== "all" ? `?hudud_id=${hudud}${soat !== "all" ? `&soat=${encodeURIComponent(soat)}` : ""}` : soat !== "all" ? `?soat=${encodeURIComponent(soat)}` : ""}`),
      mineOqi(),
    ]);
    if (z.ok && Array.isArray(z.data)) setZones(z.data);
    setOrders(o.ok && Array.isArray(o.data) ? o.data : []);
    setMine(m.filter((x) => x.holat === "yolda"));
    setLoading(false);
  }, [hudud, soat]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function harakat(o: KOrder, yol: "take" | "delivered" | "mijoz-rad-etdi", matn: string) {
    setBusy(true);
    const r = await api<any>(`/api/courier/orders/${o.id}/${yol}`, { method: "POST" });
    setBusy(false);
    if (!r.ok) return Alert.alert("Xatolik", xatoMatni(r.status, r.data));
    const saqlangan = await mineOqi();
    if (yol === "take") await mineYoz([{ ...o, holat: "yolda" }, ...saqlangan.filter((x) => x.id !== o.id)]);
    else await mineYoz(saqlangan.filter((x) => x.id !== o.id));
    Alert.alert("✅ " + matn, yol === "mijoz-rad-etdi" && r.data?.qaytarilgan_summa != null
      ? `Mijozga qaytariladi: ${money(r.data.qaytarilgan_summa)} so'm` : "");
    load();
  }

  const radEt = (o: KOrder) => Alert.alert(
    "Mijoz rad etdimi?",
    "Oldindan to'langan summadan yetkazish haqi ushlab qolinadi, qolgani (50%) mijozga qaytariladi.",
    [{ text: "Yo'q", style: "cancel" }, { text: "Ha, rad etdi", style: "destructive", onPress: () => harakat(o, "mijoz-rad-etdi", "Rad etish qayd qilindi") }]);

  const soatlar = Array.from(new Set(zones.map((z) => z.boshlanish_soati).filter(Boolean))) as string[];

  function Karta({ o, mening }: { o: KOrder; mening?: boolean }) {
    const g = googleMapsUrl(o.lokatsiya_lat, o.lokatsiya_lng, o.manzil);
    const y = yandexMapsUrl(o.lokatsiya_lat, o.lokatsiya_lng, o.manzil);
    return (
      <View style={s.card}>
        <View style={s.head}>
          <Text style={s.id}>#{o.id}</Text>
          <Badge text={mening ? "🚚 Yo'lda" : "🆕 Bo'sh"} tone={mening ? "info" : "ok"} />
        </View>
        <Text style={s.meta}>📍 {o.hudud_nomi || "Hudud"} {o.boshlanish_soati ? `· ${o.boshlanish_soati}` : ""}</Text>
        {!!o.manzil && <Text style={s.meta}>🏠 {o.manzil}</Text>}
        <Text style={s.meta}>👤 Mijoz ARZON ID: #{o.user_id}</Text>
        <View style={s.sum}>
          <Text style={s.meta}>Jami: <Text style={s.b}>{money(o.jami_narx)} so'm</Text></Text>
          <Text style={s.meta}>Qo'liga borganda olinadi: <Text style={s.b}>{money(o.qoldiq_summa)} so'm</Text></Text>
        </View>
        <View style={s.row}>
          {!!g && <Btn label="🗺 Google" tone="ghost" onPress={() => openUrl(g)} style={{ flex: 1 }} />}
          {!!y && <Btn label="🗺 Yandex" tone="ghost" onPress={() => openUrl(y)} style={{ flex: 1 }} />}
        </View>
        {mening ? (
          <View style={s.row}>
            <Btn label="✅ Topshirdim" tone="store" disabled={busy} onPress={() => harakat(o, "delivered", "Topshirildi")} style={{ flex: 1 }} />
            <Btn label="Mijoz rad etdi" tone="sale" disabled={busy} onPress={() => radEt(o)} style={{ flex: 1 }} />
          </View>
        ) : (
          <Btn label="Buyurtmani olish" disabled={busy} onPress={() => harakat(o, "take", "Buyurtma olindi")} style={{ marginTop: 10 }} />
        )}
      </View>
    );
  }

  if (loading) return <Loader />;

  return (
    <ScrollView style={{ backgroundColor: colors.bgSoft }} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <Text style={s.h1}>🚚 Kuryer paneli</Text>

      <Text style={s.h2}>Mening buyurtmalarim</Text>
      {mine.length === 0 ? <Text style={s.muted}>Yo'ldagi buyurtma yo'q.</Text> : mine.map((o) => <Karta key={o.id} o={o} mening />)}

      <Text style={s.h2}>Bo'sh buyurtmalar</Text>
      <Chips value={hudud} onChange={(k) => { setHudud(k); setSoat("all"); }}
        items={[{ key: "all", label: "Barcha hudud" }, ...zones.map((z) => ({ key: String(z.id), label: z.hudud_nomi }))]} />
      {soatlar.length > 0 && (
        <Chips value={soat} onChange={setSoat} items={[{ key: "all", label: "Barcha soat" }, ...soatlar.map((t) => ({ key: t, label: `🕘 ${t}` }))]} />
      )}
      {orders.length === 0 ? <Empty text="Hozircha bo'sh buyurtma yo'q." /> : orders.map((o) => <Karta key={o.id} o={o} />)}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: font.h1, fontWeight: "900", color: colors.text },
  h2: { fontSize: font.h3, fontWeight: "800", color: colors.text, marginTop: 18, marginBottom: 10 },
  muted: { color: colors.textMuted },
  card: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 14, marginBottom: 12, ...border.hair },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  id: { fontSize: font.h2, fontWeight: "800", color: colors.brand },
  meta: { color: colors.textMuted, fontSize: font.small, marginTop: 4 },
  b: { color: colors.text, fontWeight: "800" },
  sum: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 8, paddingTop: 6 },
  row: { flexDirection: "row", gap: 8, marginTop: 10 },
});
