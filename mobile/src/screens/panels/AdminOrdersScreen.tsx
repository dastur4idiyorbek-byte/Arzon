/**
 * Do'kon admini — buyurtmalar.
 * Backend: GET /api/admin/stores/{id}/orders,
 *   POST /api/admin/orders/{id}/payment/accept | payment/reject (chek tekshiruvi),
 *   POST /api/admin/orders/{id}/accept (tayyorlashga qabul), POST /api/admin/orders/{id}/tayyor
 *   (punktdan olinadigan — «tayyor, keling» xabari), POST /api/admin/orders/{id}/delivered.
 */
import React, { useCallback, useMemo, useState } from "react";
import { View, StyleSheet, FlatList, RefreshControl, Alert, Image, TouchableOpacity } from "react-native";
import { Text } from "../../ui/Matn";
import { useFocusEffect } from "@react-navigation/native";
import { api, money, xatoMatni } from "../../api";
import { colors, radius, spacing, font, border } from "../../theme";
import { toliqUrl } from "../../types";
import { Tovarlar } from "../../ui/BuyurtmaTarkibi";
import { googleMapsUrl, yandexMapsUrl, openUrl, callPhone } from "../../maps";
import { Loader, Empty, Btn } from "./PanelUI";
import { Input, Badge } from "../../ui/Form";

const HOLAT: Record<string, { t: string; tone: "ok" | "warn" | "bad" | "info" }> = {
  tolov_kutilmoqda: { t: "💳 To'lov kutilmoqda", tone: "warn" },
  yangi: { t: "🆕 Yangi", tone: "info" },
  tayyorlanmoqda: { t: "👨‍🍳 Tayyorlanmoqda", tone: "warn" },
  tayyor: { t: "✅ Olib ketishga tayyor", tone: "ok" },
  yolda: { t: "🚚 Yo'lda", tone: "info" },
  topshirildi: { t: "✅ Topshirildi", tone: "ok" },
  bekor_qilindi: { t: "❌ Bekor qilindi", tone: "bad" },
  mijoz_rad_etdi: { t: "↩️ Mijoz rad etdi", tone: "bad" },
};

export default function AdminOrdersScreen({ route }: any) {
  const { storeId } = route.params;
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const { ok, data } = await api<any[]>(`/api/admin/stores/${storeId}/orders`);
    setRows(ok && Array.isArray(data) ? data : []);
    setLoading(false);
  }, [storeId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const list = useMemo(() => {
    const t = q.trim().toLowerCase().replace(/^#/, "");
    if (!t) return rows;
    return rows.filter((o) =>
      String(o.id).includes(t) || (o.mijoz_ism || "").toLowerCase().includes(t) ||
      (o.mijoz_tel || "").toLowerCase().includes(t) || (o.manzil || "").toLowerCase().includes(t) ||
      (o.mahsulotlar || []).some((m: any) => String(m.nomi || "").toLowerCase().includes(t)));
  }, [rows, q]);

  async function post(path: string, body?: unknown, okText = "Bajarildi") {
    setBusy(true);
    const r = await api(path, { method: "POST", body });
    setBusy(false);
    if (r.ok) { Alert.alert("✅ " + okText); load(); }
    else Alert.alert("Xatolik", xatoMatni(r.status, r.data));
  }

  const qabulChek = (o: any) => post(`/api/admin/orders/${o.id}/payment/accept`, undefined, "To'lov tasdiqlandi");
  function radChek(o: any) {
    Alert.alert("Chekni rad etish", `#${o.id} buyurtma bekor qilinadi. Davom etasizmi?`, [
      { text: "Yo'q", style: "cancel" },
      { text: "Rad etish", style: "destructive", onPress: () => post(`/api/admin/orders/${o.id}/payment/reject`, undefined, "Chek rad etildi") },
    ]);
  }
  const qabul = (o: any) => post(`/api/admin/orders/${o.id}/accept`, undefined, "Buyurtma qabul qilindi");
  const tayyor = (o: any) => post(`/api/admin/orders/${o.id}/tayyor`, undefined, "Mijozga «tayyor» xabari yuborildi");
  const topshir = (o: any) => post(`/api/admin/orders/${o.id}/delivered`, undefined, "Topshirildi");

  if (loading) return <Loader />;

  return (
    <FlatList
      style={{ backgroundColor: colors.bgSoft }}
      contentContainerStyle={{ padding: spacing.lg }}
      data={list}
      keyExtractor={(o) => String(o.id)}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
      ListHeaderComponent={<Input placeholder="🔍 Qidirish: raqam, mijoz, tel, manzil, tovar" value={q} onChangeText={setQ} />}
      ListEmptyComponent={<Empty text="Buyurtmalar yo'q." />}
      renderItem={({ item: o }) => {
        const st = HOLAT[o.holat] || { t: o.holat, tone: "info" as const };
        const chek = toliqUrl(o.chek_rasm_url);
        const platformaKuryeri = o.yetkazish_turi === "kuryer" && o.yetkazish_rejimi === "platforma";
        const google = googleMapsUrl(null, null, o.manzil);
        const yandex = yandexMapsUrl(null, null, o.manzil);
        return (
          <View style={s.card}>
            <View style={s.head}>
              <Text style={s.code}>#{o.id}</Text>
              <Badge text={st.t} tone={st.tone} />
            </View>
            <Text style={s.meta}>👤 {o.mijoz_ism || "Mijoz"} {o.mijoz_tel ? `· ${o.mijoz_tel}` : ""}</Text>
            <View style={{ marginTop: 8 }}><Tovarlar o={o} /></View>
            {!!o.promo_kod && <Text style={s.meta}>🏷 Promo kod: {o.promo_kod}</Text>}
            <Text style={s.meta}>
              {o.yetkazish_turi === "pickup" ? "📦 Punktdan olish" : platformaKuryeri ? "🚚 ARZON kuryeri" : "🚚 O'zim yetkazaman"}
              {o.hudud_nomi ? ` · ${o.hudud_nomi}` : ""}
            </Text>
            {!!o.manzil && <Text style={s.meta}>📍 {o.manzil}</Text>}
            <View style={s.sum}>
              <Row k="Jami" v={`${money(o.jami_narx)} so'm`} />
              <Row k="Oldindan to'lov" v={`${money(o.oldindan_summa)} so'm`} />
              <Row k="Qo'liga borganda" v={`${money(o.qoldiq_summa)} so'm`} />
            </View>

            {!!chek && (
              <View style={{ marginTop: 10 }}>
                <Text style={s.label}>Chek</Text>
                <TouchableOpacity onPress={() => openUrl(chek)} activeOpacity={0.85}>
                  <Image source={{ uri: chek }} style={s.chek} resizeMode="cover" />
                </TouchableOpacity>
                {o.ai_xulosasi ? (
                  <Text style={s.ai}>🤖 AI: {o.ai_xulosasi === "mos_keladi" ? "summa mos keladi" : o.ai_xulosasi}
                    {o.ai_ochigan_summa != null ? ` (o'qilgan summa: ${money(o.ai_ochigan_summa)})` : ""}</Text>
                ) : o.ai_ochigan_summa != null ? (
                  <Text style={s.ai}>🤖 AI o'qigan summa: {money(o.ai_ochigan_summa)} (kerak: {money(o.oldindan_summa)})</Text>
                ) : null}
              </View>
            )}

            <View style={s.maps}>
              {!!google && <Btn label="🗺 Google" tone="ghost" onPress={() => openUrl(google)} style={{ flex: 1 }} />}
              {!!yandex && <Btn label="🗺 Yandex" tone="ghost" onPress={() => openUrl(yandex)} style={{ flex: 1 }} />}
              {!!o.mijoz_tel && <Btn label="📞 Qo'ng'iroq" tone="ghost" onPress={() => callPhone(o.mijoz_tel)} style={{ flex: 1 }} />}
            </View>

            {o.holat === "tolov_kutilmoqda" && (
              <View style={s.actions}>
                <Btn label="✅ Chekni tasdiqlash" tone="store" disabled={busy || !chek} onPress={() => qabulChek(o)} style={{ flex: 1 }} />
                <Btn label="Rad etish" tone="sale" disabled={busy} onPress={() => radChek(o)} style={{ flex: 1 }} />
              </View>
            )}
            {o.holat === "yangi" && (
              <View style={s.actions}>
                <Btn label="▶ Qabul qilish" tone="store" disabled={busy} onPress={() => qabul(o)} style={{ flex: 1 }} />
              </View>
            )}
            {o.holat === "tayyorlanmoqda" && o.yetkazish_turi === "pickup" && (
              <View style={s.actions}>
                <Btn label="📣 Tayyor — mijozni chaqirish" tone="store" disabled={busy} onPress={() => tayyor(o)} style={{ flex: 1 }} />
              </View>
            )}
            {o.holat === "tayyor" && (
              <Text style={s.hint}>Mijoz kelganda «QR / kod tekshirish» bo'limida QR ni skaner qiling va topshiring.</Text>
            )}
            {(o.holat === "tayyorlanmoqda" || o.holat === "tayyor" || o.holat === "yolda") && !platformaKuryeri && (
              <View style={s.actions}>
                <Btn label="✅ Topshirildi" tone={o.holat === "tayyor" ? "store" : "ghost"} disabled={busy} onPress={() => topshir(o)} style={{ flex: 1 }} />
              </View>
            )}
            {(o.holat === "tayyorlanmoqda" || o.holat === "yolda") && platformaKuryeri && (
              <Text style={s.hint}>Bu buyurtmani ARZON kuryeri topshiradi.</Text>
            )}
          </View>
        );
      }}
    />
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 }}>
      <Text style={{ color: colors.textMuted }}>{k}</Text>
      <Text style={{ color: colors.text, fontWeight: "700" }}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 14, marginBottom: 12, ...border.hair },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  code: { fontSize: font.h2, fontWeight: "800", color: colors.brand },
  item: { color: colors.text, marginTop: 4 },
  meta: { color: colors.textMuted, fontSize: font.small, marginTop: 5 },
  sum: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 10, paddingTop: 8 },
  label: { color: colors.textMuted, fontWeight: "700", fontSize: font.small, marginBottom: 6 },
  chek: { width: "100%", height: 180, borderRadius: radius.md, backgroundColor: colors.secondaryBg },
  ai: { color: colors.info, fontSize: font.small, marginTop: 6 },
  maps: { flexDirection: "row", gap: 8, marginTop: 10 },
  actions: { flexDirection: "row", gap: 8, marginTop: 10 },
  hint: { color: colors.textMuted, fontSize: font.small, marginTop: 10, textAlign: "center" },
});
