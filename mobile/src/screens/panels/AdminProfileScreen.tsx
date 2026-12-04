/** Do'kon profili. Backend: GET /api/stores/{id} (+ /api/stores koordinata), PATCH /api/admin/stores/{id}. */
import React, { useEffect, useState } from "react";
import { Alert, Switch, Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { api, xatoMatni } from "../../api";
import { colors, font } from "../../theme";
import { StoreDetail, StoreLite } from "../../types";
import { Screen, Card, Loader } from "./PanelUI";
import { Input, ImageField, PrimaryButton } from "../../ui/Form";
import { joriyJoy } from "../../location";

export default function AdminProfileScreen({ route, navigation }: any) {
  const storeId: number = route.params.storeId;
  const [d, setD] = useState<StoreDetail | null>(null);
  const [gps, setGps] = useState<{ lat: number | null; lng: number | null }>({ lat: null, lng: null });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [a, b] = await Promise.all([api<StoreDetail>(`/api/stores/${storeId}`), api<StoreLite[]>("/api/stores")]);
      if (a.ok && a.data) setD(a.data);
      const lite = (b.ok && Array.isArray(b.data) ? b.data : []).find((x) => x.id === storeId);
      setGps({ lat: lite?.lokatsiya_lat ?? null, lng: lite?.lokatsiya_lng ?? null });
    })();
  }, [storeId]);

  if (!d) return <Loader />;
  const kafe = d.turi === "kafe";
  const set = (p: Partial<StoreDetail>) => setD((x) => (x ? { ...x, ...p } : x));

  async function saqla() {
    if (!d) return;
    setBusy(true);
    const body: any = {
      nomi: d.nomi, boshqaruvchi_ismi: d.boshqaruvchi_ismi, logo: d.logo, logotip: d.logotip ?? null, manzil: d.manzil, tel: d.tel, ish_vaqti: d.ish_vaqti,
      lokatsiya_lat: gps.lat, lokatsiya_lng: gps.lng,
    };
    if (kafe) { body.ochiq = d.ochiq !== false; body.tayyorlanish_vaqti = d.tayyorlanish_vaqti ?? null; }
    const r = await api(`/api/admin/stores/${storeId}`, { method: "PATCH", body });
    setBusy(false);
    if (r.ok) { Alert.alert("✅ Saqlandi", "Do'kon profili yangilandi."); navigation.goBack(); }
    else Alert.alert("Saqlanmadi", xatoMatni(r.status, r.data));
  }

  async function joylashuv() {
    const j = await joriyJoy();
    if (!j) return Alert.alert("Ruxsat kerak", "Joylashuvga ruxsat bering.");
    setGps({ lat: j.lat, lng: j.lng });
    if (j.manzil && !d?.manzil) set({ manzil: j.manzil });
  }

  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <Card>
        <View style={s.rasmlar}>
          <ImageField label="Do'kon rasmi (1:1)" value={d.logo} onChange={(u) => set({ logo: u })} kvadrat size={130} />
          <ImageField label="Logotip (dumaloq)" value={d.logotip} onChange={(u) => set({ logotip: u })} dumaloq size={96} />
        </View>
        <Text style={s.izoh}>Rasm va logotip katalogda va magazin sahifangizda ko'rinadi.</Text>
        <Input label="Nomi" value={d.nomi} onChangeText={(t) => set({ nomi: t })} />
        <Input label="Boshqaruvchi ismi" value={d.boshqaruvchi_ismi || ""} onChangeText={(t) => set({ boshqaruvchi_ismi: t })} />
        <Input label="Manzil" value={d.manzil || ""} onChangeText={(t) => set({ manzil: t })} />
        <TouchableOpacity onPress={joylashuv} style={s.gps}>
          <Text style={s.gpsText}>{gps.lat != null ? `📍 ${gps.lat.toFixed(5)}, ${gps.lng?.toFixed(5)} (yangilash)` : "📍 GPS joylashuvini yuborish"}</Text>
        </TouchableOpacity>
        <Input label="Telefon" value={d.tel || ""} onChangeText={(t) => set({ tel: t })} keyboardType="phone-pad" />
        <Input label="Ish vaqti" value={d.ish_vaqti || ""} onChangeText={(t) => set({ ish_vaqti: t })} placeholder="09:00–21:00" />
        {kafe && (
          <>
            <View style={s.switchRow}>
              <Text style={s.label}>{d.ochiq === false ? "Hozir: Yopiq" : "Hozir: Ochiq"}</Text>
              <Switch value={d.ochiq !== false} onValueChange={(v) => set({ ochiq: v })} trackColor={{ true: colors.store }} />
            </View>
            <Input label="Tayyorlanish vaqti (daqiqa)" value={d.tayyorlanish_vaqti != null ? String(d.tayyorlanish_vaqti) : ""}
              onChangeText={(t) => set({ tayyorlanish_vaqti: t.trim() ? Number(t.replace(/\D/g, "")) : null })} keyboardType="numeric" />
          </>
        )}
        <PrimaryButton label="Saqlash" onPress={saqla} busy={busy} tone="store" />
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  gps: { height: 46, borderRadius: 12, backgroundColor: colors.infoSoft, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  gpsText: { color: colors.info, fontWeight: "800" },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  label: { fontSize: font.body, fontWeight: "800", color: colors.text },
  rasmlar: { flexDirection: "row", alignItems: "flex-start", gap: 20 },
  izoh: { fontSize: font.small, color: colors.textMuted, marginTop: -4, marginBottom: 12 },
});
