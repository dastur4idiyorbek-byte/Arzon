/**
 * Olib ketish punktlari. Lite do'kon uchun real rasm + GPS majburiy.
 * Backend: GET/POST /api/admin/stores/{id}/pickup-points, DELETE /api/admin/pickup-points/{id}.
 */
import React, { useCallback, useState } from "react";
import { View, StyleSheet, Alert, Image, TouchableOpacity } from "react-native";
import { Text } from "../../ui/Matn";
import { useFocusEffect } from "@react-navigation/native";
import { api, xatoMatni } from "../../api";
import { colors, radius, font, border } from "../../theme";
import { PickupPoint, toliqUrl } from "../../types";
import { googleMapsUrl, openUrl } from "../../maps";
import { joriyJoy } from "../../location";
import { Screen, Card, Loader, Empty } from "./PanelUI";
import { Input, ImageField, PrimaryButton, Badge } from "../../ui/Form";
import { useAdminStore } from "./useStore";

export default function AdminPickupsScreen({ route }: any) {
  const storeId: number = route.params.storeId;
  const { store } = useAdminStore(storeId);
  const lite = (store?.tarif_turi || route.params.store?.tarif_turi) === "lite";
  const [list, setList] = useState<PickupPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [nomi, setNomi] = useState("");
  const [manzil, setManzil] = useState("");
  const [vaqt, setVaqt] = useState("");
  const [rasm, setRasm] = useState<string | null>(null);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api<PickupPoint[]>(`/api/admin/stores/${storeId}/pickup-points`);
    setList(r.ok && Array.isArray(r.data) ? r.data : []);
    setLoading(false);
  }, [storeId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function joylashuv() {
    const j = await joriyJoy();
    if (!j) return Alert.alert("GPS", "Joylashuv aniqlanmadi. Ruxsatni tekshiring.");
    setGps({ lat: j.lat, lng: j.lng });
    if (j.manzil && !manzil.trim()) setManzil(j.manzil);
  }

  async function qosh() {
    if (!nomi.trim() || !manzil.trim()) return Alert.alert("Punkt", "Nom va manzilni kiriting.");
    if (lite && (!rasm || !gps)) return Alert.alert("Punkt", "Lite do'kon uchun punktning real rasmi va GPS joylashuvi majburiy.");
    setBusy(true);
    const r = await api(`/api/admin/stores/${storeId}/pickup-points`, {
      method: "POST",
      body: {
        nomi: nomi.trim(), manzil: manzil.trim(), ish_vaqti: vaqt.trim() || null, rasm_url: rasm,
        lokatsiya_lat: gps?.lat ?? null, lokatsiya_lng: gps?.lng ?? null,
        google_maps_link: gps ? googleMapsUrl(gps.lat, gps.lng) : null,
      },
    });
    setBusy(false);
    if (r.ok) { setNomi(""); setManzil(""); setVaqt(""); setRasm(null); setGps(null); load(); }
    else Alert.alert("Saqlanmadi", xatoMatni(r.status, r.data));
  }

  function ochir(p: PickupPoint) {
    Alert.alert("O'chirish", `${p.nomi} punkti o'chirilsinmi?`, [
      { text: "Yo'q", style: "cancel" },
      { text: "O'chirish", style: "destructive", onPress: async () => {
        const r = await api(`/api/admin/pickup-points/${p.id}`, { method: "DELETE" });
        if (r.ok) load(); else Alert.alert("O'chirilmadi", xatoMatni(r.status, r.data));
      } },
    ]);
  }

  if (loading) return <Loader />;

  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <Card>
        <Text style={s.h}>➕ Yangi punkt</Text>
        {lite && <Text style={s.hint}>Lite tarifda punkt uchun real rasm va GPS majburiy.</Text>}
        <Input label="Nomi" value={nomi} onChangeText={setNomi} placeholder="Masalan: Markaziy punkt" />
        <Input label="Manzil" value={manzil} onChangeText={setManzil} placeholder="Ko'cha, uy" />
        <Input label="Ish vaqti" value={vaqt} onChangeText={setVaqt} placeholder="09:00–20:00" />
        <ImageField label={lite ? "Punkt rasmi (majburiy)" : "Punkt rasmi"} value={rasm} onChange={setRasm} size={110} />
        <TouchableOpacity onPress={joylashuv} style={s.gps}>
          <Text style={s.gpsText}>{gps ? `✅ GPS: ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}` : "📍 Joylashuvni yuborish"}</Text>
        </TouchableOpacity>
        <PrimaryButton label="Punktni qo'shish" onPress={qosh} busy={busy} tone="store" />
      </Card>

      <Text style={s.h2}>Mavjud punktlar</Text>
      {list.length === 0 ? <Empty text="Punkt yo'q." /> : list.map((p) => {
        const uri = toliqUrl(p.rasm_url);
        const xarita = p.google_maps_link || googleMapsUrl(p.lokatsiya_lat, p.lokatsiya_lng, p.manzil);
        return (
          <View key={p.id} style={s.row}>
            {uri ? <Image source={{ uri }} style={s.img} /> : <View style={[s.img, { backgroundColor: colors.secondaryBg }]} />}
            <View style={{ flex: 1 }}>
              <Text style={s.nomi}>{p.nomi}</Text>
              <Text style={s.muted}>{p.manzil}</Text>
              {!!p.ish_vaqti && <Text style={s.muted}>🕘 {p.ish_vaqti}</Text>}
              <View style={{ flexDirection: "row", gap: 10, marginTop: 6, alignItems: "center" }}>
                {p.lokatsiya_lat != null && <Badge text="GPS bor" tone="ok" />}
                {!!xarita && <TouchableOpacity onPress={() => openUrl(xarita)}><Text style={s.link}>🗺 Xarita</Text></TouchableOpacity>}
                <TouchableOpacity onPress={() => ochir(p)}><Text style={s.del}>O'chirish</Text></TouchableOpacity>
              </View>
            </View>
          </View>
        );
      })}
    </Screen>
  );
}

const s = StyleSheet.create({
  h: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginBottom: 10 },
  h2: { fontSize: font.h3, fontWeight: "800", color: colors.text, marginVertical: 8 },
  hint: { color: colors.warn, fontSize: font.small, marginBottom: 10 },
  gps: { backgroundColor: colors.brandSoft, borderRadius: radius.md, padding: 14, marginBottom: 12, alignItems: "center" },
  gpsText: { color: colors.brandDark, fontWeight: "800" },
  row: { flexDirection: "row", gap: 12, backgroundColor: colors.bg, borderRadius: radius.lg, padding: 12, marginBottom: 10, ...border.hair },
  img: { width: 72, height: 72, borderRadius: radius.md },
  nomi: { fontWeight: "800", color: colors.text, fontSize: font.h3 },
  muted: { color: colors.textMuted, fontSize: font.small, marginTop: 2 },
  link: { color: colors.info, fontWeight: "700" },
  del: { color: colors.sale, fontWeight: "800" },
});
