/**
 * Tovar sahifasidagi «Fikrlar» bo'limi: o'rtacha baho, 5→1 taqsimot, fikrlar ro'yxati va fikr yozish oynasi.
 * Ko'rish — hamma uchun. Yozish — faqat kirganlar (aks holda kirish sahifasiga yuboriladi).
 * Backend: GET/POST/DELETE /api/products/{id}/sharhlar.
 */
import React, { useCallback, useEffect, useState } from "react";
import { View, StyleSheet, TouchableOpacity, Modal, TextInput, Alert, KeyboardAvoidingView, Platform } from "react-native";
import { Text } from "./Matn";
import { Ionicons } from "./Ikonka";
import { api, xatoMatni } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { useAuth } from "../auth/AuthContext";
import { PrimaryButton } from "./Form";
import { Yulduzlar, YulduzTanlash, BAHO_MATNI, YULDUZ } from "./Stars";

type Sharh = { id: number; ism: string; baho: number; matn: string | null; sana: string; xarid_qilgan: boolean; meniki: boolean };
type Javob = { ortacha: number | null; soni: number; taqsimot: Record<string, number>; sharhlar: Sharh[]; mening: Sharh | null; xarid_qilganman: boolean };

const KORSATISH = 3;

function sanaMatni(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}

export function Sharhlar({ productId, navigation, onYangilandi }: {
  productId: number; navigation: any; onYangilandi?: (ortacha: number | null, soni: number) => void;
}) {
  const { user } = useAuth();
  const [j, setJ] = useState<Javob | null>(null);
  const [hammasi, setHammasi] = useState(false);
  const [oyna, setOyna] = useState(false);

  const load = useCallback(async () => {
    const r = await api<Javob>(`/api/products/${productId}/sharhlar`);
    if (r.ok && r.data) { setJ(r.data); onYangilandi?.(r.data.ortacha, r.data.soni); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, user?.id]);
  useEffect(() => { load(); }, [load]);

  function yozish() {
    if (!user) {
      Alert.alert("Fikr qoldirish", "Fikr qoldirish uchun hisobingizga kiring.", [
        { text: "Bekor", style: "cancel" },
        { text: "Kirish", onPress: () => navigation.navigate("Login") },
      ]);
      return;
    }
    setOyna(true);
  }

  if (!j) return null;
  const royxat = hammasi ? j.sharhlar : j.sharhlar.slice(0, KORSATISH);

  return (
    <View style={s.bolim}>
      <View style={s.sarlavhaQator}>
        <Text style={s.sarlavha}>Fikrlar{j.soni ? ` · ${j.soni}` : ""}</Text>
        <TouchableOpacity onPress={yozish} hitSlop={8} style={s.yozBtn}>
          <Ionicons name={j.mening ? "create-outline" : "add"} size={16} color={colors.brand} />
          <Text style={s.yozText}>{j.mening ? "Tahrirlash" : "Fikr yozish"}</Text>
        </TouchableOpacity>
      </View>

      {j.soni === 0 ? (
        <TouchableOpacity style={s.bosh} onPress={yozish} activeOpacity={0.8}>
          <Yulduzlar baho={0} size={22} />
          <Text style={s.boshText}>Hali fikr yo'q. Birinchi bo'lib baho bering!</Text>
        </TouchableOpacity>
      ) : (
        <View style={s.xulosa}>
          <View style={s.ortacha}>
            <Text style={s.ortachaSon}>{j.ortacha?.toFixed(1)}</Text>
            <Yulduzlar baho={j.ortacha || 0} size={14} />
            <Text style={s.ortachaIzoh}>{j.soni} ta baho</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            {[5, 4, 3, 2, 1].map((b) => {
              const n = j.taqsimot[String(b)] || 0;
              return (
                <View key={b} style={s.taqQator}>
                  <Text style={s.taqRaqam}>{b}</Text>
                  <Ionicons name="star" size={10} color={YULDUZ} />
                  <View style={s.taqFon}><View style={[s.taqTola, { width: `${(n / j.soni) * 100}%` }]} /></View>
                  <Text style={s.taqSoni}>{n}</Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {royxat.map((r) => (
        <View key={r.id} style={s.sharh}>
          <View style={s.sharhBosh}>
            <View style={s.avatar}><Text style={s.avatarText}>{r.ism[0]?.toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.ism}>{r.ism}{r.meniki ? " (siz)" : ""}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Yulduzlar baho={r.baho} size={11} />
                <Text style={s.sana}>{sanaMatni(r.sana)}</Text>
              </View>
            </View>
            {r.xarid_qilgan && (
              <View style={s.xarid}><Ionicons name="bag-check" size={11} color={colors.store} /><Text style={s.xaridText}>Xarid qilgan</Text></View>
            )}
          </View>
          {!!r.matn && <Text style={s.matn}>{r.matn}</Text>}
        </View>
      ))}
      {j.sharhlar.length > KORSATISH && (
        <TouchableOpacity onPress={() => setHammasi((v) => !v)} style={s.hammasi}>
          <Text style={s.hammasiText}>{hammasi ? "Kamroq ko'rsatish" : `Barcha fikrlar (${j.sharhlar.length})`}</Text>
        </TouchableOpacity>
      )}

      <YozishOynasi ochiq={oyna} productId={productId} mening={j.mening} xaridQilgan={j.xarid_qilganman}
        onYop={() => setOyna(false)} onSaqlandi={() => { setOyna(false); load(); }} />
    </View>
  );
}

function YozishOynasi({ ochiq, productId, mening, xaridQilgan, onYop, onSaqlandi }: {
  ochiq: boolean; productId: number; mening: Sharh | null; xaridQilgan: boolean; onYop: () => void; onSaqlandi: () => void;
}) {
  const [baho, setBaho] = useState(0);
  const [matn, setMatn] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (ochiq) { setBaho(mening?.baho || 0); setMatn(mening?.matn || ""); }
  }, [ochiq, mening]);

  async function saqla() {
    if (!baho) return Alert.alert("Baho", "Yulduzchani bosib baho bering.");
    setBusy(true);
    const r = await api(`/api/products/${productId}/sharhlar`, { method: "POST", body: { baho, matn: matn.trim() || null } });
    setBusy(false);
    if (r.ok) onSaqlandi(); else Alert.alert("Saqlanmadi", xatoMatni(r.status, r.data));
  }
  function ochir() {
    Alert.alert("Fikrni o'chirish", "Fikringiz o'chirilsinmi?", [
      { text: "Yo'q", style: "cancel" },
      { text: "O'chirish", style: "destructive", onPress: async () => {
        const r = await api(`/api/products/${productId}/sharhlar`, { method: "DELETE" });
        if (r.ok) onSaqlandi(); else Alert.alert("O'chirilmadi", xatoMatni(r.status, r.data));
      } },
    ]);
  }

  return (
    <Modal visible={ochiq} transparent animationType="slide" onRequestClose={onYop}>
      <KeyboardAvoidingView style={s.modalFon} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onYop} />
        <View style={s.modal}>
          <View style={s.tutqich} />
          <Text style={s.modalSarlavha}>{mening ? "Fikringizni tahrirlash" : "Tovarga baho bering"}</Text>
          {!xaridQilgan && <Text style={s.modalIzoh}>Sotib olgan bo'lsangiz, fikringiz «Xarid qilgan» belgisi bilan chiqadi.</Text>}
          <View style={{ marginTop: spacing.lg }}><YulduzTanlash baho={baho} onChange={setBaho} /></View>
          <Text style={s.bahoMatni}>{BAHO_MATNI[baho] || " "}</Text>
          <TextInput style={s.input} value={matn} onChangeText={setMatn} multiline maxLength={1000}
            placeholder="Tovar haqida fikringiz (ixtiyoriy): sifati, o'lchami mos keldimi…" placeholderTextColor={colors.textFaint} />
          <PrimaryButton label={mening ? "Saqlash" : "Yuborish"} onPress={saqla} busy={busy} />
          {!!mening && (
            <TouchableOpacity onPress={ochir} style={s.ochir}><Text style={s.ochirText}>Fikrni o'chirish</Text></TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  bolim: { marginTop: spacing.xl, gap: spacing.md },
  sarlavhaQator: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sarlavha: { fontSize: font.h3, fontWeight: "800", color: colors.text },
  yozBtn: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.brandSoft, paddingHorizontal: 12, height: 32, borderRadius: radius.pill },
  yozText: { color: colors.brand, fontWeight: "800", fontSize: font.small },
  bosh: { alignItems: "center", gap: 8, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.bgSoft },
  boshText: { color: colors.textMuted, fontSize: font.small, fontWeight: "600" },
  xulosa: { flexDirection: "row", alignItems: "center", gap: spacing.lg, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.bgSoft },
  ortacha: { alignItems: "center", gap: 3, minWidth: 84 },
  ortachaSon: { fontSize: 34, fontWeight: "900", color: colors.text, letterSpacing: -0.8 },
  ortachaIzoh: { fontSize: font.tiny, color: colors.textMuted, fontWeight: "600" },
  taqQator: { flexDirection: "row", alignItems: "center", gap: 4 },
  taqRaqam: { width: 10, fontSize: font.tiny, color: colors.textMuted, fontWeight: "700", textAlign: "right" },
  taqFon: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: "hidden" },
  taqTola: { height: 6, borderRadius: 3, backgroundColor: YULDUZ },
  taqSoni: { width: 22, fontSize: font.tiny, color: colors.textFaint, textAlign: "right" },
  sharh: { gap: 6, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  sharhBosh: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "900", color: colors.textMuted },
  ism: { fontWeight: "800", color: colors.text, fontSize: font.small + 1 },
  sana: { fontSize: font.tiny, color: colors.textFaint },
  xarid: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: colors.storeSoft, paddingHorizontal: 7, height: 20, borderRadius: radius.pill },
  xaridText: { color: colors.store, fontSize: 10, fontWeight: "800" },
  matn: { color: colors.text, fontSize: font.body, lineHeight: 21 },
  hammasi: { alignItems: "center", paddingVertical: 12, borderRadius: radius.md, ...border.hair },
  hammasiText: { color: colors.text, fontWeight: "800" },

  modalFon: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)" },
  modal: { backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: spacing.xl, paddingBottom: 36 },
  tutqich: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: spacing.md },
  modalSarlavha: { fontSize: font.h2, fontWeight: "900", color: colors.text, textAlign: "center" },
  modalIzoh: { fontSize: font.small, color: colors.textMuted, textAlign: "center", marginTop: 4 },
  bahoMatni: { textAlign: "center", fontWeight: "800", color: colors.text, marginTop: 8, marginBottom: spacing.md, minHeight: 20 },
  input: { minHeight: 96, maxHeight: 180, borderRadius: radius.md, backgroundColor: colors.bgSoft, padding: spacing.md, color: colors.text, fontSize: font.body, textAlignVertical: "top", marginBottom: spacing.md },
  ochir: { alignItems: "center", paddingVertical: 12, marginTop: 4 },
  ochirText: { color: colors.sale, fontWeight: "800" },
});
