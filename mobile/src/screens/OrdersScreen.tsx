/**
 * Buyurtmalarim: to'lov turi, oldindan/qoldiq summa, hudud va vaqt, rad etilganda qaytarilgan summa,
 * tugagan buyurtmani o'chirish va «Shikoyat yuborish».
 * Backend: GET /api/orders, DELETE /api/orders/{id}, POST /api/shikoyat.
 */
import React, { useCallback, useState } from "react";
import { View, StyleSheet, FlatList, RefreshControl, TouchableOpacity, Modal, Alert, KeyboardAvoidingView, Platform } from "react-native";
import { Text } from "../ui/Matn";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "../ui/Ikonka";
import { api, money, xatoMatni } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { Order, qatorMatni } from "../types";
import { Loader } from "./panels/PanelUI";
import { useAuth } from "../auth/AuthContext";
import { Badge, Input, PrimaryButton } from "../ui/Form";
import { pickImage, uploadImage } from "../upload";
import { QrKod } from "../ui/QrKod";
import { googleMapsUrl, openUrl } from "../maps";

export const HOLAT: Record<string, { t: string; tone: "ok" | "warn" | "bad" | "info" }> = {
  tolov_kutilmoqda: { t: "💳 To'lov kutilmoqda", tone: "warn" },
  yangi: { t: "🆕 Yangi", tone: "info" },
  tayyorlanmoqda: { t: "📦 Tayyorlanmoqda", tone: "warn" },
  tayyor: { t: "✅ Olib ketishga tayyor", tone: "ok" },
  yolda: { t: "🚚 Yo'lda", tone: "info" },
  topshirildi: { t: "✅ Topshirildi", tone: "ok" },
  bekor_qilindi: { t: "❌ Bekor qilindi", tone: "bad" },
  mijoz_rad_etdi: { t: "↩️ Mijoz rad etdi", tone: "bad" },
};
export const TUGAGAN = ["topshirildi", "bekor_qilindi", "mijoz_rad_etdi"];

function tolovTuri(o: Order): string {
  if (o.tolov_turi) return o.tolov_turi;
  return Number(o.qoldiq_summa || 0) > 0 ? "50% oldindan + 50% qo'liga borganda" : "100% oldindan";
}

export default function OrdersScreen({ navigation }: any) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [shik, setShik] = useState<Order | null>(null);
  const [matn, setMatn] = useState("");
  const [rasm, setRasm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    const { ok, data } = await api<Order[]>("/api/orders");
    setRows(ok && Array.isArray(data) ? data : []);
    setLoading(false);
  }, [user]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!user) {
    return (
      <View style={s.guest}>
        <Text style={{ fontSize: 46 }}>📦</Text>
        <Text style={s.emptyTitle}>Buyurtmalarni ko'rish uchun kiring</Text>
        <View style={{ width: 220, marginTop: 12 }}><PrimaryButton label="Kirish" onPress={() => navigation.navigate("Login")} /></View>
      </View>
    );
  }
  if (loading) return <Loader />;

  function ochir(o: Order) {
    Alert.alert("Buyurtmani o'chirish", `#${o.id} buyurtma ro'yxatdan o'chiriladi.`, [
      { text: "Bekor", style: "cancel" },
      { text: "O'chirish", style: "destructive", onPress: async () => {
        const r = await api(`/api/orders/${o.id}`, { method: "DELETE" });
        if (r.ok) setRows((x) => x.filter((y) => y.id !== o.id));
        else Alert.alert("O'chirilmadi", xatoMatni(r.status, r.data));
      } },
    ]);
  }

  async function shikoyatYubor() {
    if (!shik) return;
    if (matn.trim().length < 3) return Alert.alert("Shikoyat", "Shikoyat matnini yozing (kamida 3 belgi).");
    setBusy(true);
    const r = await api("/api/shikoyat", { method: "POST", body: { order_id: shik.id, matn: matn.trim(), rasm_url: rasm || undefined } });
    setBusy(false);
    if (r.ok) {
      setShik(null); setMatn(""); setRasm(null);
      Alert.alert("✅ Yuborildi", "Shikoyatingiz ko'rib chiqiladi. Javob bildirishnoma orqali keladi.");
    } else Alert.alert("Yuborilmadi", xatoMatni(r.status, r.data));
  }

  return (
    <>
      <FlatList
        style={{ backgroundColor: colors.bgSoft }}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md }}
        data={rows}
        keyExtractor={(o) => String(o.id)}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.brand} />}
        ListHeaderComponent={rows.length ? <Text style={s.h1}>Buyurtmalarim</Text> : null}
        ListEmptyComponent={
          <View style={s.guest}>
            <Text style={{ fontSize: 46 }}>📦</Text>
            <Text style={s.emptyTitle}>Buyurtmalar yo'q</Text>
            <Text style={s.muted}>Katalogdan mahsulot tanlab, birinchi buyurtmangizni bering.</Text>
          </View>
        }
        renderItem={({ item: o }) => {
          const st = HOLAT[o.holat] || { t: o.holat, tone: "info" as const };
          const rad = o.holat === "mijoz_rad_etdi" || !!o.mijoz_rad_etdi;
          const tolovKutmoqda = o.holat === "tolov_kutilmoqda";
          const tugagan = TUGAGAN.includes(o.holat);
          return (
            <View style={s.card}>
              <View style={s.top}>
                <Text style={s.id}>Buyurtma #{o.id}</Text>
                <Badge text={st.t} tone={st.tone} />
              </View>
              {(o.mahsulotlar || []).map((m: any, i: number) => (
                <Text key={i} style={s.item}>• {qatorMatni(m)}</Text>
              ))}
              <View style={s.sep} />
              <Line a="To'lov turi" b={tolovTuri(o)} />
              <Line a="Jami" b={`${money(o.jami_narx)} som`} />
              <Line a="Oldindan to'langan" b={`${money(o.oldindan_summa || 0)} som`} />
              {Number(o.qoldiq_summa || 0) > 0 && <Line a="Qo'liga borganda" b={`${money(o.qoldiq_summa || 0)} som`} bold />}
              {!!o.hudud_nomi && <Line a="Hudud" b={o.hudud_nomi} />}
              {!!(o.yetkazish_vaqti || o.boshlanish_soati) && <Line a="Yetkazish vaqti" b={String(o.yetkazish_vaqti || o.boshlanish_soati)} />}
              <Line a="Olish usuli" b={o.yetkazish_turi === "pickup" ? "Punkt / olib ketish" : "Kuryer"} />
              {!!o.olish_joyi && !tugagan && o.holat !== "bekor_qilindi" && <OlishJoyi j={o.olish_joyi} tayyor={o.holat === "tayyor"} />}
              {rad && <Text style={s.refund}>↩️ Mijoz rad etdi — qaytarilgan summa: {money(o.qaytarilgan_summa || 0)} som</Text>}
              {!!o.kod && !tugagan && (
                <View style={s.qrBlok}>
                  <QrKod matn={`ARZON:${o.kod}`} olcham={170} />
                  <Text style={s.kod}>{o.kod}</Text>
                  <Text style={s.qrIzoh}>{o.yetkazish_turi === "pickup"
                    ? "Olishga borganda shu QR ni ko'rsating — sotuvchi skaner qiladi."
                    : "Kuryerga shu kodni ayting."}</Text>
                </View>
              )}
              {!!o.kod && tugagan && <Text style={s.kodKichik}>🔑 Buyurtma kodi: {o.kod}</Text>}
              {!!o.sovga_kodi && (
                <View style={[s.sovga, o.sovga_berildi && { opacity: 0.6 }]}>
                  <Text style={s.sovgaSarlavha}>{o.sovga_berildi ? "🎁 Sovg'a olindi" : "🎉 Sizga sovg'a bor!"}</Text>
                  {!o.sovga_berildi && <View style={{ marginTop: 8 }}><QrKod matn={`ARZON-SOVGA:${o.sovga_kodi}`} olcham={130} /></View>}
                  <Text style={s.sovgaKod}>{o.sovga_kodi}</Text>
                  {!o.sovga_berildi && <Text style={s.sovgaIzoh}>Sovg'a nimaligi — sir 🤫 Shu QR ni do'konga ko'rsating va sovg'angizni oling.</Text>}
                </View>
              )}
              {!o.kod && !tolovKutmoqda && o.holat !== "bekor_qilindi" && <Text style={s.muted}>Kod to'lov tasdiqlangach beriladi.</Text>}

              <View style={s.actions}>
                {tolovKutmoqda && (
                  <ActionBtn label={o.chek_rasm_url ? "🧾 Chekni almashtirish" : "💳 To'lash / chek yuklash"} tone="brand"
                    onPress={() => navigation.navigate("OrderPayment", { orderId: o.id, summa: o.oldindan_summa })} />
                )}
                <ActionBtn label="⚠️ Shikoyat yuborish" tone="warn" onPress={() => { setShik(o); setMatn(""); setRasm(null); }} />
                {tugagan && <ActionBtn label="🗑 O'chirish" tone="bad" onPress={() => ochir(o)} />}
              </View>
            </View>
          );
        }}
      />

      <Modal visible={!!shik} transparent animationType="slide" onRequestClose={() => setShik(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.modalBg}>
          <View style={s.modal}>
            <Text style={s.h2}>⚠️ Shikoyat — buyurtma #{shik?.id}</Text>
            <Input label="Muammo nima?" value={matn} onChangeText={setMatn} multiline placeholder="Shikoyatingizni yozing" />
            <TouchableOpacity style={s.rasmBtn} onPress={async () => {
              const a = await pickImage(false); if (!a) return;
              const url = await uploadImage(a, false); if (url) setRasm(url);
            }}>
              <Text style={s.rasmText}>{rasm ? "✅ Rasm biriktirildi (almashtirish)" : "📷 Rasm biriktirish (ixtiyoriy)"}</Text>
            </TouchableOpacity>
            <PrimaryButton label="Yuborish" onPress={shikoyatYubor} busy={busy} />
            <TouchableOpacity onPress={() => setShik(null)} style={{ padding: 14, alignItems: "center" }}>
              <Text style={{ color: colors.textMuted, fontWeight: "700" }}>Bekor qilish</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

function OlishJoyi({ j, tayyor }: { j: NonNullable<Order["olish_joyi"]>; tayyor: boolean }) {
  const xarita = j.google_maps_link || googleMapsUrl(j.lat, j.lng, j.manzil);
  return (
    <View style={[s.joy, tayyor && s.joyTayyor]}>
      <Text style={s.joySarlavha}>{tayyor ? "✅ Tayyor — olib ketishingiz mumkin" : "📍 Qayerdan olasiz"}</Text>
      {!!j.nomi && <Text style={s.joyNomi}>{j.nomi}</Text>}
      {!!j.manzil && <Text style={s.muted}>{j.manzil}</Text>}
      {!!j.ish_vaqti && <Text style={s.muted}>🕘 {j.ish_vaqti}</Text>}
      {!!xarita && (
        <TouchableOpacity onPress={() => openUrl(xarita)}><Text style={s.joyLink}>🗺 Xaritada ochish</Text></TouchableOpacity>
      )}
    </View>
  );
}

function Line({ a, b, bold }: { a: string; b: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 2, gap: 8 }}>
      <Text style={s.muted}>{a}</Text>
      <Text style={[{ color: colors.text, flexShrink: 1, textAlign: "right" }, bold && { fontWeight: "900" }]}>{b}</Text>
    </View>
  );
}

function ActionBtn({ label, onPress, tone }: { label: string; onPress: () => void; tone: "brand" | "warn" | "bad" }) {
  const c = tone === "brand" ? colors.brand : tone === "warn" ? colors.warn : colors.sale;
  return (
    <TouchableOpacity onPress={onPress} style={[s.act, { borderColor: c }]}>
      <Text style={{ color: c, fontWeight: "800", fontSize: font.small }}>{label}</Text>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  guest: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: 6, backgroundColor: colors.bgSoft },
  emptyTitle: { fontSize: font.h2, fontWeight: "800", color: colors.text, textAlign: "center" },
  h1: { fontSize: font.h1, fontWeight: "900", color: colors.text },
  h2: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginBottom: 12 },
  muted: { color: colors.textMuted, fontSize: font.small },
  card: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 14, ...border.hair },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  id: { fontWeight: "900", color: colors.text, fontSize: font.h3 },
  item: { color: colors.text, fontSize: font.body, paddingVertical: 1 },
  sep: { height: 1, backgroundColor: colors.lineSoft, marginVertical: 8 },
  refund: { color: colors.sale, fontWeight: "800", marginTop: 8 },
  kod: { color: colors.text, fontWeight: "900", marginTop: 8, fontSize: 22, letterSpacing: 4 },
  kodKichik: { color: colors.textMuted, fontWeight: "700", marginTop: 8 },
  qrBlok: { alignItems: "center", marginTop: 12, padding: 14, borderRadius: 16, backgroundColor: colors.bgSoft },
  qrIzoh: { color: colors.textMuted, fontSize: font.small, textAlign: "center", marginTop: 4 },
  joy: { marginTop: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.bgSoft, gap: 2 },
  joyTayyor: { backgroundColor: colors.storeSoft, borderWidth: 1.5, borderColor: colors.store },
  joySarlavha: { fontWeight: "900", color: colors.text, marginBottom: 2 },
  joyNomi: { fontWeight: "800", color: colors.text },
  joyLink: { color: colors.info, fontWeight: "800", marginTop: 4 },
  sovga: { marginTop: 10, alignItems: "center", padding: 12, borderRadius: 14, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.brand, backgroundColor: colors.brandSoft },
  sovgaSarlavha: { color: colors.brandDark, fontWeight: "900", fontSize: font.h3 },
  sovgaKod: { color: colors.text, fontWeight: "900", fontSize: 26, letterSpacing: 3, marginTop: 4 },
  sovgaIzoh: { color: colors.textMuted, fontSize: font.small, textAlign: "center", marginTop: 4 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  act: { paddingHorizontal: 12, height: 38, borderRadius: radius.sm, borderWidth: 1.5, justifyContent: "center" },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modal: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: spacing.lg },
  rasmBtn: { height: 46, borderRadius: radius.md, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  rasmText: { color: colors.textMuted, fontWeight: "700" },
});
