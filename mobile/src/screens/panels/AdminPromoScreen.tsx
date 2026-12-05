/**
 * Do'kon admini — promo kodlar: yaratish, ro'yxat, o'chirish.
 * Backend: POST/GET /api/admin/stores/{id}/promo, DELETE /api/admin/promo/{id}.
 */
import React, { useCallback, useState } from "react";
import { View, StyleSheet, Alert, TouchableOpacity } from "react-native";
import { Text } from "../../ui/Matn";
import { useFocusEffect } from "@react-navigation/native";
import { api, xatoMatni } from "../../api";
import { colors, radius, font, border } from "../../theme";
import { Screen, Card, Loader, Empty } from "./PanelUI";
import { Input, Chips, Label, PrimaryButton, sana } from "../../ui/Form";

const MUDDATLAR: { key: string; label: string; kun: number | null }[] = [
  { key: "1", label: "1 kun", kun: 1 }, { key: "3", label: "3 kun", kun: 3 }, { key: "7", label: "1 hafta", kun: 7 },
  { key: "30", label: "1 oy", kun: 30 }, { key: "0", label: "Muddatsiz", kun: null },
];

type Promo = { id: number; kod: string; chegirma_foizi: number; muddat: string | null };

export default function AdminPromoScreen({ route }: any) {
  const { storeId } = route.params;
  const [list, setList] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);
  const [kod, setKod] = useState("");
  const [foiz, setFoiz] = useState("10");
  const [muddat, setMuddat] = useState("7");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api<Promo[]>(`/api/admin/stores/${storeId}/promo`);
    setList(r.ok && Array.isArray(r.data) ? r.data : []);
    setLoading(false);
  }, [storeId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  function tasodifiy() {
    const b = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    setKod(Array.from({ length: 6 }, () => b[Math.floor(Math.random() * b.length)]).join(""));
  }

  async function yarat() {
    const k = kod.trim().toUpperCase();
    if (k.length < 3) return Alert.alert("Kod", "Kod kamida 3 belgidan iborat bo'lsin.");
    const f = Number(foiz);
    if (!Number.isInteger(f) || f < 1 || f > 99) return Alert.alert("Foiz", "1 dan 99 gacha butun son kiriting.");
    const kun = MUDDATLAR.find((m) => m.key === muddat)?.kun ?? null;
    const iso = kun == null ? null : new Date(Date.now() + kun * 86400000).toISOString().replace("Z", "");
    setBusy(true);
    const r = await api(`/api/admin/stores/${storeId}/promo`, {
      method: "POST", body: { kod: k, chegirma_foizi: f, muddat: iso },
    });
    setBusy(false);
    if (r.ok) { setKod(""); load(); Alert.alert("✅ Promo yaratildi", `Kod: ${k} · Chegirma: ${f}%`); }
    else Alert.alert("Yaratilmadi", xatoMatni(r.status, r.data));
  }

  function ochir(p: Promo) {
    Alert.alert("O'chirish", `${p.kod} promo kodi o'chirilsinmi?`, [
      { text: "Yo'q", style: "cancel" },
      { text: "O'chirish", style: "destructive", onPress: async () => {
        const r = await api(`/api/admin/promo/${p.id}`, { method: "DELETE" });
        if (r.ok) load(); else Alert.alert("Xatolik", xatoMatni(r.status, r.data));
      } },
    ]);
  }

  if (loading) return <Loader />;

  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <Card>
        <Text style={s.h}>➕ Yangi promo kod</Text>
        <Input label="Kod" value={kod} onChangeText={(t) => setKod(t.toUpperCase())} autoCapitalize="characters" placeholder="Masalan: YANGI10" />
        <TouchableOpacity onPress={tasodifiy}><Text style={s.link}>✨ Kodni avtomatik yaratish</Text></TouchableOpacity>
        <Input label="Chegirma foizi" value={foiz} onChangeText={setFoiz} keyboardType="number-pad" />
        <Label>Amal qilish muddati</Label>
        <Chips items={MUDDATLAR.map(({ key, label }) => ({ key, label }))} value={muddat} onChange={setMuddat} />
        <PrimaryButton label="Yaratish" onPress={yarat} busy={busy} tone="store" />
      </Card>

      <Text style={s.h2}>Mavjud promo kodlar</Text>
      {list.length === 0 ? <Empty text="Promo kod yo'q." /> : list.map((p) => {
        const tugagan = !!p.muddat && new Date(p.muddat + (p.muddat.endsWith("Z") ? "" : "Z")).getTime() < Date.now();
        return (
          <View key={p.id} style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.kod}>{p.kod}</Text>
              <Text style={s.muted}>{p.chegirma_foizi}% chegirma · {p.muddat ? `${sana(p.muddat)} gacha` : "muddatsiz"}{tugagan ? " · ⌛ tugagan" : ""}</Text>
            </View>
            <TouchableOpacity onPress={() => ochir(p)} hitSlop={10}><Text style={s.del}>O'chirish</Text></TouchableOpacity>
          </View>
        );
      })}
    </Screen>
  );
}

const s = StyleSheet.create({
  h: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginBottom: 10 },
  h2: { fontSize: font.h3, fontWeight: "800", color: colors.text, marginVertical: 8 },
  link: { color: colors.brand, fontWeight: "700", marginBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", backgroundColor: colors.bg, borderRadius: radius.lg, padding: 14, marginBottom: 10, ...border.hair },
  kod: { fontSize: font.h2, fontWeight: "900", letterSpacing: 2, color: colors.brandDark },
  muted: { color: colors.textMuted, fontSize: font.small, marginTop: 2 },
  del: { color: colors.sale, fontWeight: "800" },
});
