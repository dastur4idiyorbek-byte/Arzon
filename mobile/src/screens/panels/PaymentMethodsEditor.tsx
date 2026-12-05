/** To'lov usullari tahrirlagichi — sotuvchi (o'z usullari) va super-admin (platforma usullari) uchun umumiy. */
import React, { useState } from "react";
import { View, StyleSheet, TouchableOpacity, Alert, Image, Switch } from "react-native";
import { Text } from "../../ui/Matn";
import { colors, radius, font } from "../../theme";
import { TolovUsuli, toliqUrl } from "../../types";
import { Card, Btn, Empty } from "./PanelUI";
import { Chips, Input, ImageField, PrimaryButton } from "../../ui/Form";

export const USUL_TURLARI = [
  { key: "karta", label: "💳 Bank kartasi" },
  { key: "telefon", label: "📱 Telefon" },
  { key: "qr_kod", label: "🔳 QR kod" },
  { key: "crypto", label: "🔗 Kripto" },
];

const BOSH: TolovUsuli = { turi: "karta", nomi: "", qiymat: "", egasi: "", qr_rasm_url: null, faol: true };

export function PaymentMethodsEditor({ items, onCreate, onUpdate, onDelete }: {
  items: TolovUsuli[];
  onCreate: (u: TolovUsuli) => Promise<boolean>;
  onUpdate: (u: TolovUsuli, index: number) => Promise<boolean>;
  onDelete: (u: TolovUsuli, index: number) => Promise<boolean>;
}) {
  const [forma, setForma] = useState<{ u: TolovUsuli; index: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<TolovUsuli>) => setForma((f) => (f ? { ...f, u: { ...f.u, ...p } } : f));

  async function saqla() {
    if (!forma) return;
    const u = forma.u;
    if (!u.nomi.trim()) return Alert.alert("Diqqat", "Nomini kiriting.");
    if (u.turi === "qr_kod" ? !u.qr_rasm_url : !(u.qiymat || "").trim()) {
      return Alert.alert("Diqqat", u.turi === "qr_kod" ? "QR kod rasmini yuklang." : "Karta/telefon/hamyon raqamini kiriting.");
    }
    setBusy(true);
    const ok = forma.index < 0 ? await onCreate(u) : await onUpdate(u, forma.index);
    setBusy(false);
    if (ok) setForma(null);
  }

  function ochir(u: TolovUsuli, i: number) {
    Alert.alert("O'chirish", `«${u.nomi}» o'chirilsinmi?`, [
      { text: "Yo'q", style: "cancel" },
      { text: "O'chirish", style: "destructive", onPress: () => { onDelete(u, i); } },
    ]);
  }

  return (
    <View>
      {items.length === 0 && !forma && <Empty text="Hozircha to'lov usuli yo'q." />}
      {items.map((u, i) => (
        <Card key={`${u.id ?? "n"}-${i}`}>
          <Text style={s.nomi}>{u.nomi} <Text style={s.muted}>({u.turi})</Text></Text>
          {!!u.qiymat && <Text style={s.qiymat} selectable>{u.qiymat}</Text>}
          {!!u.egasi && <Text style={s.muted}>👤 {u.egasi}</Text>}
          {!!u.qr_rasm_url && <Image source={{ uri: toliqUrl(u.qr_rasm_url)! }} style={s.qr} />}
          <View style={s.row}>
            <Btn label="Tahrirlash" tone="ghost" onPress={() => setForma({ u: { ...u }, index: i })} style={{ flex: 1 }} />
            <Btn label="O'chirish" tone="sale" onPress={() => ochir(u, i)} style={{ flex: 1 }} />
          </View>
        </Card>
      ))}

      {forma ? (
        <Card>
          <Text style={s.nomi}>{forma.index < 0 ? "Yangi to'lov usuli" : "Tahrirlash"}</Text>
          <Chips items={USUL_TURLARI} value={forma.u.turi} onChange={(k) => set({ turi: k })} />
          <Input label="Nomi" value={forma.u.nomi} onChangeText={(t) => set({ nomi: t })} placeholder="Masalan: Optima karta" />
          {forma.u.turi !== "qr_kod" && (
            <Input label="Raqam / hamyon" value={forma.u.qiymat || ""} onChangeText={(t) => set({ qiymat: t })} autoCapitalize="none" />
          )}
          <Input label="Egasi" value={forma.u.egasi || ""} onChangeText={(t) => set({ egasi: t })} />
          <ImageField label="QR kod rasmi" value={forma.u.qr_rasm_url} onChange={(u) => set({ qr_rasm_url: u })} size={120} />
          <View style={s.switchRow}>
            <Text style={s.muted}>Faol</Text>
            <Switch value={forma.u.faol !== false} onValueChange={(v) => set({ faol: v })} trackColor={{ true: colors.store }} />
          </View>
          <PrimaryButton label="Saqlash" onPress={saqla} busy={busy} tone="store" />
          <TouchableOpacity onPress={() => setForma(null)} style={{ padding: 12, alignItems: "center" }}>
            <Text style={{ color: colors.textMuted, fontWeight: "700" }}>Bekor qilish</Text>
          </TouchableOpacity>
        </Card>
      ) : (
        <Btn label="＋ To'lov usuli qo'shish" onPress={() => setForma({ u: { ...BOSH }, index: -1 })} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  nomi: { fontWeight: "800", color: colors.text, fontSize: font.h3, marginBottom: 4 },
  muted: { color: colors.textMuted, fontSize: font.small },
  qiymat: { color: colors.brandDark, fontWeight: "800", fontSize: font.h3, marginVertical: 4 },
  qr: { width: 110, height: 110, borderRadius: radius.sm, marginVertical: 6 },
  row: { flexDirection: "row", gap: 8, marginTop: 8 },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
});
