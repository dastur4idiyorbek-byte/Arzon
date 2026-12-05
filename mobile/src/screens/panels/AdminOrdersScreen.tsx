/**
 * Do'kon admini — buyurtmalar (xaridordagi kabi aniq ko'rinish):
 *   • yuqorida saralash: Hammasi / Harakat kerak / Jarayonda / Tugagan (sonlari bilan);
 *   • har kartada: xaridor, «buyurtma yo'li» diagrammasi, «hozir siz nima qilasiz» qatori,
 *     tovarlar (rasm, variant/o'lcham/rang), to'liq hisob (asl narx → chegirma → promo → jami), chek va tugmalar.
 * Backend: GET /api/admin/stores/{id}/orders,
 *   POST /api/admin/orders/{id}/payment/accept | payment/reject (chek tekshiruvi),
 *   POST /api/admin/orders/{id}/accept (tayyorlashga qabul), POST /api/admin/orders/{id}/tayyor
 *   (punktdan olinadigan — «tayyor, keling» xabari), POST /api/admin/orders/{id}/delivered.
 */
import React, { useCallback, useMemo, useState } from "react";
import { View, StyleSheet, FlatList, RefreshControl, Alert, Image, TouchableOpacity } from "react-native";
import { Text } from "../../ui/Matn";
import { Ionicons } from "../../ui/Ikonka";
import { useFocusEffect } from "@react-navigation/native";
import { api, money, xatoMatni } from "../../api";
import { colors, radius, spacing, font, border } from "../../theme";
import { toliqUrl } from "../../types";
import { Tovarlar, Hisob, HozirgiHolat } from "../../ui/BuyurtmaTarkibi";
import { BuyurtmaYoli, qisqaVaqt } from "../../ui/BuyurtmaYoli";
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

type Guruh = "hammasi" | "harakat" | "jarayon" | "tugagan";
/** Sotuvchidan harakat kutayotgan buyurtma: chek keldi yoki to'langan, lekin qabul qilinmagan. */
const harakatKerak = (o: any) => (o.holat === "tolov_kutilmoqda" && !!o.chek_rasm_url) || o.holat === "yangi";
const guruhi = (o: any): Guruh =>
  harakatKerak(o) ? "harakat"
    : ["topshirildi", "bekor_qilindi", "mijoz_rad_etdi"].includes(o.holat) ? "tugagan"
    : "jarayon";  // to'lov kutilayotganlar ham shu yerda

export default function AdminOrdersScreen({ route, navigation }: any) {
  const { storeId } = route.params;
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [guruh, setGuruh] = useState<Guruh>("hammasi");

  const load = useCallback(async () => {
    const { ok, data } = await api<any[]>(`/api/admin/stores/${storeId}/orders`);
    setRows(ok && Array.isArray(data) ? data : []);
    setLoading(false);
  }, [storeId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const sonlar = useMemo(() => ({
    hammasi: rows.length,
    harakat: rows.filter((o) => guruhi(o) === "harakat").length,
    jarayon: rows.filter((o) => guruhi(o) === "jarayon").length,
    tugagan: rows.filter((o) => guruhi(o) === "tugagan").length,
  }), [rows]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase().replace(/^#/, "");
    return rows.filter((o) => guruh === "hammasi" || guruhi(o) === guruh).filter((o) => !t ||
      String(o.id).includes(t) || (o.mijoz_ism || "").toLowerCase().includes(t) ||
      (o.mijoz_tel || "").toLowerCase().includes(t) || (o.manzil || "").toLowerCase().includes(t) ||
      (o.mahsulotlar || []).some((m: any) => String(m.nomi || "").toLowerCase().includes(t)));
  }, [rows, q, guruh]);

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

  const GURUHLAR: [Guruh, string][] = [["hammasi", "Hammasi"], ["harakat", "Harakat kerak"], ["jarayon", "Jarayonda"], ["tugagan", "Tugagan"]];

  return (
    <FlatList
      style={{ backgroundColor: colors.bgSoft }}
      contentContainerStyle={{ padding: spacing.lg }}
      data={list}
      keyExtractor={(o) => String(o.id)}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
      ListHeaderComponent={
        <View>
          <Input placeholder="🔍 Qidirish: raqam, mijoz, tel, tovar" value={q} onChangeText={setQ} />
          <View style={s.guruhlar}>
            {GURUHLAR.map(([k, nom]) => {
              const faol = guruh === k;
              const son = sonlar[k];
              return (
                <TouchableOpacity key={k} onPress={() => setGuruh(k)} style={[s.guruh, faol && s.guruhOn]} activeOpacity={0.8}>
                  <Text style={[s.guruhText, faol && { color: "#fff" }]}>{nom}</Text>
                  {son > 0 && (
                    <View style={[s.son, k === "harakat" && { backgroundColor: colors.sale }, faol && k !== "harakat" && { backgroundColor: "rgba(255,255,255,0.25)" }]}>
                      <Text style={[s.sonText, (k === "harakat" || faol) && { color: "#fff" }]}>{son}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      }
      ListEmptyComponent={<Empty text={guruh === "harakat" ? "Sizni kutayotgan buyurtma yo'q 👍" : "Buyurtmalar yo'q."} />}
      renderItem={({ item: o }) => {
        const st = HOLAT[o.holat] || { t: o.holat, tone: "info" as const };
        const chek = toliqUrl(o.chek_rasm_url);
        const kuryer = o.yetkazish_turi === "kuryer";
        const platformaKuryeri = kuryer && o.yetkazish_rejimi === "platforma";
        const google = kuryer ? googleMapsUrl(null, null, o.manzil) : null;
        const yandex = kuryer ? yandexMapsUrl(null, null, o.manzil) : null;
        return (
          <View style={[s.card, harakatKerak(o) && s.cardHarakat]}>
            {/* Sarlavha */}
            <View style={s.head}>
              <View style={{ flex: 1 }}>
                <Text style={s.code}>Buyurtma #{o.id}</Text>
                {!!o.yaratilgan_vaqt && <Text style={s.meta}>{qisqaVaqt(o.yaratilgan_vaqt)}</Text>}
              </View>
              <Badge text={st.t} tone={st.tone} />
            </View>

            {/* Xaridor */}
            <View style={s.mijoz}>
              <View style={s.avatar}><Ionicons name="person" size={16} color={colors.textMuted} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.mijozIsm}>{o.mijoz_ism || "Xaridor"}</Text>
                {!!o.mijoz_tel && <Text style={s.meta}>{o.mijoz_tel}</Text>}
              </View>
              {!!o.mijoz_tel && (
                <TouchableOpacity style={s.qongiroq} onPress={() => callPhone(o.mijoz_tel)} hitSlop={6}>
                  <Ionicons name="call" size={18} color={colors.store} />
                </TouchableOpacity>
              )}
            </View>

            {/* Buyurtma yo'li */}
            <View style={s.yol}><BuyurtmaYoli o={o} /></View>
            <HozirgiHolat o={o} sotuvchi />

            {/* Tovarlar va hisob */}
            <Text style={s.bolim}>Tovarlar</Text>
            <Tovarlar o={o} navigation={navigation} />
            <Hisob o={o} sotuvchi />

            <View style={s.usul}>
              <Ionicons name={kuryer ? "bicycle-outline" : "storefront-outline"} size={18} color={colors.textMuted} />
              <Text style={s.usulText}>
                {!kuryer ? "Punktdan olib ketadi" : platformaKuryeri ? "ARZON kuryeri yetkazadi" : "O'zingiz yetkazasiz"}
                {o.hudud_nomi ? ` · ${o.hudud_nomi}` : ""}
              </Text>
            </View>
            {!!o.manzil && kuryer && <Text style={s.meta}>📍 {o.manzil}</Text>}
            {(!!google || !!yandex) && (
              <View style={s.maps}>
                {!!google && <Btn label="🗺 Google" tone="ghost" onPress={() => openUrl(google)} style={{ flex: 1 }} />}
                {!!yandex && <Btn label="🗺 Yandex" tone="ghost" onPress={() => openUrl(yandex)} style={{ flex: 1 }} />}
              </View>
            )}

            {!!chek && (
              <View style={{ marginTop: 12 }}>
                <Text style={s.label}>To'lov cheki (bosib kattalashtiring)</Text>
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
            {o.holat === "tayyorlanmoqda" && !kuryer && (
              <View style={s.actions}>
                <Btn label="📣 Tayyor — mijozni chaqirish" tone="store" disabled={busy} onPress={() => tayyor(o)} style={{ flex: 1 }} />
              </View>
            )}
            {["tayyorlanmoqda", "tayyor", "yolda"].includes(o.holat) && !platformaKuryeri && (
              <View style={s.actions}>
                <Btn label="✅ Topshirildi" tone={o.holat === "tayyor" ? "store" : "ghost"} disabled={busy} onPress={() => topshir(o)} style={{ flex: 1 }} />
              </View>
            )}
            {["tayyorlanmoqda", "yolda"].includes(o.holat) && platformaKuryeri && (
              <Text style={s.hint}>Bu buyurtmani ARZON kuryeri topshiradi.</Text>
            )}
          </View>
        );
      }}
    />
  );
}

const s = StyleSheet.create({
  guruhlar: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  guruh: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, height: 36, borderRadius: 18, backgroundColor: colors.bg, ...border.hair },
  guruhOn: { backgroundColor: colors.text, borderColor: colors.text },
  guruhText: { fontWeight: "800", color: colors.text, fontSize: font.small },
  son: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
  sonText: { fontSize: 11, fontWeight: "900", color: colors.text },
  card: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 14, marginBottom: 12, ...border.hair },
  cardHarakat: { borderColor: colors.warn, borderWidth: 1.5 },
  head: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  code: { fontSize: font.h3, fontWeight: "900", color: colors.text },
  mijoz: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: radius.md, backgroundColor: colors.bgSoft },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
  mijozIsm: { fontWeight: "800", color: colors.text },
  qongiroq: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.storeSoft, alignItems: "center", justifyContent: "center" },
  yol: { marginVertical: 8, marginHorizontal: -6 },
  bolim: { fontWeight: "900", color: colors.text, fontSize: font.body, marginTop: 14, marginBottom: 8 },
  meta: { color: colors.textMuted, fontSize: font.small, marginTop: 2 },
  usul: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  usulText: { color: colors.text, fontWeight: "700", flex: 1 },
  label: { color: colors.textMuted, fontWeight: "700", fontSize: font.small, marginBottom: 6 },
  chek: { width: "100%", height: 180, borderRadius: radius.md, backgroundColor: colors.secondaryBg },
  ai: { color: colors.info, fontSize: font.small, marginTop: 6 },
  maps: { flexDirection: "row", gap: 8, marginTop: 10 },
  actions: { flexDirection: "row", gap: 8, marginTop: 10 },
  hint: { color: colors.textMuted, fontSize: font.small, marginTop: 10, textAlign: "center" },
});
