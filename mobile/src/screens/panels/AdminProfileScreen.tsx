/** Do'kon profili. Backend: GET /api/stores/{id} (+ /api/stores koordinata), PATCH /api/admin/stores/{id}. */
import React, { useEffect, useState } from "react";
import { Alert, Switch, TouchableOpacity, View, StyleSheet, Image, ActivityIndicator } from "react-native";
import { Text } from "../../ui/Matn";
import { Ionicons } from "../../ui/Ikonka";
import { api, xatoMatni } from "../../api";
import { colors, font } from "../../theme";
import { StoreDetail, StoreLite, toliqUrl } from "../../types";
import { pickImage, uploadImage } from "../../upload";
import { Screen, Card, Loader } from "./PanelUI";
import { Input, ImageField, PrimaryButton } from "../../ui/Form";
import { joriyJoy } from "../../location";

const MAX_RASM = 6;

/**
 * Do'kon rasmlari (6 tagacha). Birinchisi — asosiy: katalog kartochkasida va sahifaga kirganda birinchi
 * shu chiqadi; qolganlari magazin sahifasida surib ko'riladi. Rasm bosilsa — «Asosiy qilish» / «O'chirish».
 */
function RasmlarTahrir({ rasmlar, onChange }: { rasmlar: string[]; onChange: (r: string[]) => void }) {
  const [busy, setBusy] = useState(false);
  async function qosh() {
    const a = await pickImage(false, true);
    if (!a) return;
    setBusy(true);
    const url = await uploadImage(a);
    setBusy(false);
    if (!url) return Alert.alert("Yuklanmadi", "Rasmni yuklab bo'lmadi. Qayta urinib ko'ring.");
    onChange([...rasmlar, url].slice(0, MAX_RASM));
  }
  function bos(i: number) {
    const tugmalar: any[] = [];
    if (i > 0) tugmalar.push({ text: "⭐ Asosiy qilish", onPress: () => onChange([rasmlar[i], ...rasmlar.filter((_, j) => j !== i)]) });
    tugmalar.push({ text: "O'chirish", style: "destructive", onPress: () => onChange(rasmlar.filter((_, j) => j !== i)) });
    tugmalar.push({ text: "Bekor", style: "cancel" });
    Alert.alert(i === 0 ? "Asosiy rasm" : `${i + 1}-rasm`, undefined, tugmalar);
  }
  return (
    <View>
      <Text style={s.label}>Do'kon rasmlari ({rasmlar.length}/{MAX_RASM})</Text>
      <View style={s.tor}>
        {rasmlar.map((u, i) => (
          <TouchableOpacity key={u + i} style={s.katak} onPress={() => bos(i)} activeOpacity={0.8}>
            <Image source={{ uri: toliqUrl(u) || undefined }} style={s.katakRasm} resizeMode="cover" />
            {i === 0
              ? <View style={s.asosiy}><Text style={s.asosiyText}>Asosiy</Text></View>
              : <View style={s.raqam}><Text style={s.raqamText}>{i + 1}</Text></View>}
          </TouchableOpacity>
        ))}
        {rasmlar.length < MAX_RASM && (
          <TouchableOpacity style={[s.katak, s.qoshKatak]} onPress={qosh} disabled={busy} activeOpacity={0.7}>
            {busy ? <ActivityIndicator color={colors.brand} />
              : <><Ionicons name="add" size={26} color={colors.brand} /><Text style={s.qoshText}>Rasm</Text></>}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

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
  // Eski do'konda faqat `logo` bo'lishi mumkin — u birinchi rasm sifatida ko'rinadi.
  const rasmlar = () => (d?.rasmlar?.length ? d.rasmlar : d?.logo ? [d.logo] : []);

  async function saqla() {
    if (!d) return;
    setBusy(true);
    const body: any = {
      nomi: d.nomi, boshqaruvchi_ismi: d.boshqaruvchi_ismi, rasmlar: rasmlar(), logo: rasmlar()[0] ?? null, logotip: d.logotip ?? null, manzil: d.manzil, tel: d.tel, ish_vaqti: d.ish_vaqti,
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
        <RasmlarTahrir rasmlar={rasmlar()} onChange={(r) => set({ rasmlar: r, logo: r[0] ?? null })} />
        <Text style={s.izoh}>Asosiy rasm katalogda ko'rinadi. Magazin sahifangizda xaridor qolgan rasmlarni surib ko'radi. Rasmni bossangiz — asosiy qilish yoki o'chirish.</Text>
        <ImageField label="Logotip (dumaloq)" value={d.logotip} onChange={(u) => set({ logotip: u })} dumaloq size={96} />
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
  izoh: { fontSize: font.small, color: colors.textMuted, marginTop: 8, marginBottom: 14, lineHeight: 18 },
  tor: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 },
  katak: { width: "30.5%", aspectRatio: 1, borderRadius: 14, overflow: "hidden", backgroundColor: colors.secondaryBg },
  katakRasm: { width: "100%", height: "100%" },
  asosiy: { position: "absolute", left: 6, bottom: 6, backgroundColor: colors.brand, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  asosiyText: { color: "#fff", fontSize: 10, fontWeight: "900" },
  raqam: { position: "absolute", left: 6, bottom: 6, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  raqamText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  qoshKatak: { alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.brand + "66", backgroundColor: colors.brandSoft },
  qoshText: { color: colors.brand, fontWeight: "800", fontSize: font.small },
});
