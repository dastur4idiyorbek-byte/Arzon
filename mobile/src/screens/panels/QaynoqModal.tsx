/**
 * Sotuvchi: tovarga 🔥 qaynoq chegirma qo'yish (oddiy chegirmaga qo'shimcha, vaqti cheklangan).
 * Foiz va muddat tanlanadi, narx oldindan ko'rsatiladi; xohlasa xaridorlarga xabar (do'kondan sutkada bir marta).
 * Backend: POST/DELETE /api/admin/products/{id}/qaynoq.
 */
import React, { useEffect, useState } from "react";
import { View, StyleSheet, Modal, TouchableOpacity, Switch, Alert, TextInput } from "react-native";
import { Text } from "../../ui/Matn";
import { api, money, xatoMatni } from "../../api";
import { colors, radius, spacing, font } from "../../theme";
import { PrimaryButton } from "../../ui/Form";
import { QIZIL, useQolganVaqt } from "../../ui/Qaynoq";

const FOIZLAR = [10, 15, 20, 30, 40, 50];
const MUDDATLAR: [number, string][] = [[3, "3 soat"], [6, "6 soat"], [12, "12 soat"], [24, "1 sutka"], [72, "3 kun"]];

export function QaynoqModal({ tovar, onYop, onSaqlandi }: { tovar: any | null; onYop: () => void; onSaqlandi: () => void }) {
  const [foiz, setFoiz] = useState(20);
  const [boshqa, setBoshqa] = useState("");
  const [soat, setSoat] = useState(24);
  const [xabar, setXabar] = useState(true);
  const [busy, setBusy] = useState(false);
  const faol = !!tovar?.qaynoq_foizi;
  const qolgan = useQolganVaqt(tovar?.qaynoq_tugash);
  useEffect(() => { if (tovar) { setFoiz(tovar.qaynoq_foizi || 20); setBoshqa(""); setSoat(24); setXabar(true); } }, [tovar]);
  if (!tovar) return null;

  const tanlangan = boshqa.trim() ? Number(boshqa.replace(/\D/g, "")) : foiz;
  // Oddiy chegirmadan keyingi narx ustiga qaynoq foiz.
  const asos = tovar.skidka_foizi && tovar.yakuniy_narx != null ? tovar.yakuniy_narx : tovar.narxi;
  const yangi = Math.round(asos * (100 - (tanlangan || 0)) / 100);
  const jami = tovar.narxi > 0 ? Math.round((1 - yangi / tovar.narxi) * 100) : 0;

  async function boshla() {
    if (!tanlangan || tanlangan < 5 || tanlangan > 90) return Alert.alert("Foiz", "Chegirma 5% dan 90% gacha bo'lsin.");
    setBusy(true);
    const r = await api<any>(`/api/admin/products/${tovar.id}/qaynoq`, { method: "POST", body: { foiz: tanlangan, soat, xabar } });
    setBusy(false);
    if (!r.ok) return Alert.alert("Saqlanmadi", xatoMatni(r.status, r.data));
    const izoh = !xabar ? "" : r.data?.xabar_yuborildi ? "\n\n📣 Xaridorlarga xabar yuborildi."
      : "\n\nXabar yuborilmadi: do'kondan xaridorlarga sutkada bir marta xabar boradi.";
    Alert.alert("🔥 Qaynoq chegirma boshlandi", `Yangi narx: ${money(r.data?.sotuv_narxi ?? yangi)} som (−${r.data?.umumiy_foiz ?? jami}%).${izoh}`);
    onSaqlandi();
  }
  function toxtat() {
    Alert.alert("To'xtatish", "Qaynoq chegirma to'xtatilsinmi?", [
      { text: "Yo'q", style: "cancel" },
      { text: "To'xtatish", style: "destructive", onPress: async () => {
        const r = await api<any>(`/api/admin/products/${tovar.id}/qaynoq`, { method: "DELETE" });
        if (!r.ok) return Alert.alert("Xatolik", xatoMatni(r.status, r.data));
        if (r.data?.ogohlantirish) Alert.alert("⚠️ Qimor xavfi — ogohlantirish", `${r.data.ogohlantirish}\n\n🎁 Sovg'a aksiyasi davomida chegirmani olib tashlash ARZON ma'muriyatiga yuborildi.`);
        onSaqlandi();
      } },
    ]);
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onYop}>
      <View style={s.fon}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onYop} />
        <View style={s.oyna}>
          <View style={s.tutqich} />
          <Text style={s.sarlavha}>🔥 Qaynoq chegirma</Text>
          <Text style={s.izoh} numberOfLines={2}>{tovar.nomi} — tez sotish uchun qisqa muddatli qo'shimcha chegirma. Rasm ustida qizil yozuv bilan chiqadi.</Text>

          {faol && (
            <View style={s.faol}>
              <Text style={s.faolText}>Hozir faol: −{tovar.qaynoq_foizi}% · tugashiga {qolgan || "—"}</Text>
              <TouchableOpacity onPress={toxtat}><Text style={s.toxtat}>To'xtatish</Text></TouchableOpacity>
            </View>
          )}

          <Text style={s.label}>Qo'shimcha chegirma</Text>
          <View style={s.chiplar}>
            {FOIZLAR.map((f) => {
              const on = !boshqa.trim() && foiz === f;
              return (
                <TouchableOpacity key={f} style={[s.chip, on && s.chipOn]} onPress={() => { setFoiz(f); setBoshqa(""); }}>
                  <Text style={[s.chipText, on && { color: "#fff" }]}>−{f}%</Text>
                </TouchableOpacity>
              );
            })}
            <TextInput style={[s.chip, s.boshqa, !!boshqa.trim() && { borderColor: QIZIL }]} value={boshqa}
              onChangeText={setBoshqa} placeholder="Boshqa %" keyboardType="numeric" maxLength={2} placeholderTextColor={colors.textFaint} />
          </View>

          <Text style={s.label}>Qancha vaqt</Text>
          <View style={s.chiplar}>
            {MUDDATLAR.map(([h, nom]) => (
              <TouchableOpacity key={h} style={[s.chip, soat === h && s.chipOn]} onPress={() => setSoat(h)}>
                <Text style={[s.chipText, soat === h && { color: "#fff" }]}>{nom}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={s.narxQuti}>
            <Text style={s.eski}>{money(tovar.narxi)} som</Text>
            <Text style={s.yangi}>{money(yangi)} som</Text>
            <View style={s.jami}><Text style={s.jamiText}>−{jami}%</Text></View>
          </View>
          {!!tovar.skidka_foizi && <Text style={s.kichik}>Oddiy −{tovar.skidka_foizi}% chegirma ustiga qo'shiladi.</Text>}

          <View style={s.xabar}>
            <View style={{ flex: 1 }}>
              <Text style={s.xabarNom}>📣 Xaridorlarga xabar yuborish</Text>
              <Text style={s.kichik}>Do'koningizdan sutkada bir marta</Text>
            </View>
            <Switch value={xabar} onValueChange={setXabar} trackColor={{ true: QIZIL }} />
          </View>

          <PrimaryButton label={faol ? "Yangilash" : "🔥 Boshlash"} onPress={boshla} busy={busy} tone="sale" />
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  fon: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)" },
  oyna: { backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: spacing.xl, paddingBottom: 34 },
  tutqich: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: spacing.md },
  sarlavha: { fontSize: font.h2, fontWeight: "900", color: colors.text },
  izoh: { color: colors.textMuted, fontSize: font.small, marginTop: 4, lineHeight: 18 },
  faol: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.md, padding: 10, borderRadius: 12, backgroundColor: colors.saleSoft },
  faolText: { flex: 1, color: QIZIL, fontWeight: "800", fontSize: font.small },
  toxtat: { color: QIZIL, fontWeight: "900", textDecorationLine: "underline" },
  label: { fontWeight: "800", color: colors.text, marginTop: spacing.lg, marginBottom: 8 },
  chiplar: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, height: 38, borderRadius: radius.pill, backgroundColor: colors.secondaryBg, justifyContent: "center", borderWidth: 1.5, borderColor: "transparent" },
  chipOn: { backgroundColor: QIZIL },
  chipText: { fontWeight: "800", color: colors.text },
  boshqa: { minWidth: 90, color: colors.text, fontWeight: "800", paddingVertical: 0 },
  narxQuti: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: spacing.lg, padding: 12, borderRadius: 14, backgroundColor: colors.saleSoft },
  eski: { color: colors.textMuted, textDecorationLine: "line-through", fontWeight: "700" },
  yangi: { flex: 1, color: QIZIL, fontWeight: "900", fontSize: font.h2 },
  jami: { backgroundColor: QIZIL, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  jamiText: { color: "#fff", fontWeight: "900" },
  kichik: { color: colors.textMuted, fontSize: font.tiny + 1, marginTop: 4 },
  xabar: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: spacing.lg },
  xabarNom: { fontWeight: "800", color: colors.text },
});
