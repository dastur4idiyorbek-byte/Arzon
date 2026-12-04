/**
 * Sotuvchi bo'lish (KYC): tarif, F.I.Sh., pasport oldi/orqa + selfi, do'kon ma'lumotlari va obuna cheki.
 * Backend: GET /api/tariflar, GET /api/platform/tolov-usullari,
 *          POST /api/super-admin/seller-requests, POST /api/super-admin/seller-requests/{id}/chek.
 * Admin paneldan `route.params.sorov_turi` = "yangilash" | "pro_otish" bilan ham ochiladi.
 */
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, Image, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import * as Clipboard from "expo-clipboard";
import { api, money, xatoMatni } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { useAuth } from "../auth/AuthContext";
import { useTelegramAuth } from "../auth/useTelegramAuth";
import { TolovUsuli, toliqUrl } from "../types";
import { Screen, Card, Loader } from "./panels/PanelUI";
import { Input, ImageField, Chips, Label, PrimaryButton, Badge } from "../ui/Form";
import { pickImage, uploadChek, Picked } from "../upload";
import { joriyJoy } from "../location";

type Tarif = { id: number; turi: string; nomi: string; mahsulot_limiti: number | null; oylik_narx: number };
type Sorov = { id: number; sorov_turi: string; tarif_turi: string; dokon_nomi: string; holat: string; chek_rasm_url: string | null; ai_xulosasi: string | null };

const HOLAT: Record<string, [string, "ok" | "warn" | "bad"]> = {
  kutilmoqda: ["⏳ Ko'rib chiqilmoqda", "warn"], tasdiqlandi: ["✅ Tasdiqlandi", "ok"], rad_etildi: ["❌ Rad etildi", "bad"],
};

export default function BecomeSellerScreen({ route, navigation }: any) {
  const { user } = useAuth();
  const sorovTuri: string = route?.params?.sorov_turi || "yangi";
  const [tariflar, setTariflar] = useState<Tarif[]>([]);
  const [usullar, setUsullar] = useState<TolovUsuli[]>([]);
  const [mine, setMine] = useState<Sorov[]>([]);
  const [loading, setLoading] = useState(true);
  const [tarifId, setTarifId] = useState<number | null>(route?.params?.tarif_turi ? null : null);
  const [fish, setFish] = useState(user?.ism || "");
  const [tel, setTel] = useState(user?.tel || "");
  const [oldi, setOldi] = useState<string | null>(null);
  const [orqa, setOrqa] = useState<string | null>(null);
  const [selfi, setSelfi] = useState<string | null>(null);
  const [dokonNomi, setDokonNomi] = useState("");
  const [manzil, setManzil] = useState("");
  const [ishVaqti, setIshVaqti] = useState("");
  const [rasm, setRasm] = useState<string | null>(null);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [chek, setChek] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const tg = useTelegramAuth("ulash");

  const load = useCallback(async () => {
    const [t, u, m] = await Promise.all([
      api<Tarif[]>("/api/tariflar"),
      api<TolovUsuli[]>("/api/platform/tolov-usullari"),
      api<Sorov[]>("/api/super-admin/seller-requests/mine"),
    ]);
    const list = t.ok && Array.isArray(t.data) ? t.data : [];
    setTariflar(list);
    setUsullar(u.ok && Array.isArray(u.data) ? u.data : []);
    setMine(m.ok && Array.isArray(m.data) ? m.data : []);
    const want = route?.params?.tarif_turi as string | undefined;
    setTarifId((cur) => cur ?? (want ? list.find((x) => x.turi === want)?.id : undefined) ?? list[0]?.id ?? null);
    setLoading(false);
  }, [route?.params?.tarif_turi]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { if (user) { setFish((v) => v || user.ism || ""); setTel((v) => v || user.tel || ""); } }, [user]);

  if (loading) return <Loader />;
  if (!user?.telegram_id) {
    // Lite/Pro obuna faqat Telegram ulangan hisob bilan: buyurtma xabarlari bot orqali keladi,
    // raqam tasdiqlangan bo'ladi. Backend ham buni tekshiradi (403).
    return (
      <Screen style={{ backgroundColor: colors.bgSoft }}>
        <Card style={{ alignItems: "center", paddingVertical: 28 }}>
          <View style={s.tgDoira}><Ionicons name="paper-plane" size={30} color="#fff" /></View>
          <Text style={[s.h1, { textAlign: "center", marginTop: spacing.md }]}>Avval Telegramni ulang</Text>
          <Text style={[s.muted, { textAlign: "center", lineHeight: 19 }]}>
            Sotuvchi bo'lish (Lite / Pro obuna) faqat Telegram ulangan hisob bilan mumkin.
            Buyurtmalar haqidagi xabarlar sizga ARZON boti orqali bir zumda keladi, raqamingiz esa tasdiqlanadi.
          </Text>
          <View style={{ height: spacing.lg }} />
          {tg.kutilmoqda ? (
            <View style={{ alignItems: "center", gap: 10 }}>
              <ActivityIndicator color="#229ED9" />
              <Text style={s.muted}>Telegram'da «📱 Raqamni ulashish» tugmasini bosing…</Text>
              <TouchableOpacity onPress={tg.botniOch}><Text style={s.tgLink}>Telegramni qayta ochish</Text></TouchableOpacity>
              <TouchableOpacity onPress={tg.bekor}><Text style={s.muted}>Bekor qilish</Text></TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={s.tgBtn} onPress={tg.boshla} disabled={tg.boshlanmoqda} activeOpacity={0.85}>
              {tg.boshlanmoqda ? <ActivityIndicator color="#fff" /> : <Ionicons name="paper-plane" size={18} color="#fff" />}
              <Text style={s.tgBtnText}>Telegramni ulash</Text>
            </TouchableOpacity>
          )}
        </Card>
      </Screen>
    );
  }
  const tarif = tariflar.find((t) => t.id === tarifId) || null;
  const turi = tarif?.turi || "lite";
  const toliq = turi === "pro" || turi === "kafe";

  async function joylashuv() {
    const j = await joriyJoy();
    if (!j) return Alert.alert("Ruxsat kerak", "Joylashuvga ruxsat bering.");
    setGps({ lat: j.lat, lng: j.lng });
    if (j.manzil && !manzil) setManzil(j.manzil);
  }

  async function yubor() {
    if (!tarif) return Alert.alert("Tarif", "Tarifni tanlang.");
    if (!fish.trim() || !tel.trim() || !dokonNomi.trim()) return Alert.alert("Diqqat", "F.I.Sh., telefon va do'kon nomini kiriting.");
    if (!oldi || !orqa || !selfi) return Alert.alert("Pasport", "Pasport oldi, orqa va selfi rasmlari majburiy.");
    if (toliq && !rasm) return Alert.alert("Do'kon rasmi", "Do'kon uchun 1:1 rasm yuklang.");
    if (!chek) return Alert.alert("Chek", "Obuna to'lovi chekini yuklang.");
    setBusy(true);
    const { ok, status, data } = await api<{ id: number }>("/api/super-admin/seller-requests", {
      method: "POST",
      body: {
        sorov_turi: sorovTuri, tarif_id: tarif.id, tarif_turi: turi, dokon_turi: turi === "kafe" ? "kafe" : "magazin",
        fish: fish.trim(), tel: tel.trim(), dokon_nomi: dokonNomi.trim(),
        manzil: manzil.trim() || null, ish_vaqti: ishVaqti.trim() || null, dokon_rasm_url: toliq ? rasm : null,
        lokatsiya_lat: gps?.lat ?? null, lokatsiya_lng: gps?.lng ?? null,
        pasport_oldi_url: oldi, pasport_orqa_url: orqa, selfi_pasport_url: selfi,
      },
    });
    if (!ok || !data) { setBusy(false); return Alert.alert("Yuborilmadi", xatoMatni(status, data)); }
    const c = await uploadChek(`/api/super-admin/seller-requests/${data.id}/chek`, chek);
    setBusy(false);
    Alert.alert(c.ok ? "✅ Ariza yuborildi" : "Ariza yuborildi, chek yuklanmadi",
      c.ok ? "Super-admin arizangizni ko'rib chiqadi. Tasdiqlansa, do'koningiz ochiladi."
        : "Chekni pastdagi «Mening arizalarim» bo'limidan qayta yuklang.",
      [{ text: "OK", onPress: () => load() }]);
    setChek(null);
  }

  async function chekKeyin(id: number) {
    const a = await pickImage(false);
    if (!a) return;
    const c = await uploadChek(`/api/super-admin/seller-requests/${id}/chek`, a);
    Alert.alert(c.ok ? "✅ Chek yuklandi" : "Yuklanmadi", c.ok ? "" : xatoMatni(c.status, c.data));
    load();
  }

  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <Text style={s.h1}>🏪 {sorovTuri === "yangilash" ? "Obunani yangilash" : sorovTuri === "pro_otish" ? "Pro tarifga o'tish" : "Sotuvchi bo'lish"}</Text>

      <Label>Tarif</Label>
      {tariflar.length === 0 && <Text style={s.muted}>Tariflar topilmadi.</Text>}
      {tariflar.map((t) => (
        <TouchableOpacity key={t.id} onPress={() => setTarifId(t.id)} style={[s.tarif, t.id === tarifId && s.tarifOn]}>
          <View style={{ flex: 1 }}>
            <Text style={s.tarifNomi}>{t.nomi} <Text style={s.muted}>({t.turi.toUpperCase()})</Text></Text>
            <Text style={s.muted}>{t.mahsulot_limiti == null ? "Cheksiz mahsulot" : `${t.mahsulot_limiti} tagacha mahsulot`}</Text>
          </View>
          <Text style={s.narx}>{money(t.oylik_narx)} / oy</Text>
        </TouchableOpacity>
      ))}

      <Card style={{ marginTop: spacing.md }}>
        <Input label="F.I.Sh." value={fish} onChangeText={setFish} placeholder="Familiya Ism Sharif" />
        <Input label="Telefon" value={tel} onChangeText={setTel} keyboardType="phone-pad" placeholder="+998 ..." />
        <Input label={turi === "kafe" ? "Kafe nomi" : "Do'kon nomi"} value={dokonNomi} onChangeText={setDokonNomi} />
        <View style={s.imgRow}>
          <ImageField label="Pasport oldi" value={oldi} onChange={setOldi} maxfiy />
          <ImageField label="Pasport orqa" value={orqa} onChange={setOrqa} maxfiy />
          <ImageField label="Selfi" value={selfi} onChange={setSelfi} maxfiy />
        </View>
        <Text style={s.hint}>🔒 Pasport rasmlari maxfiy saqlanadi — faqat super-admin ko'ra oladi.</Text>
      </Card>

      {toliq && (
        <Card>
          <ImageField label="Do'kon rasmi (1:1)" value={rasm} onChange={setRasm} kvadrat size={120} />
          <Input label="Manzil" value={manzil} onChangeText={setManzil} />
          <TouchableOpacity onPress={joylashuv} style={s.gpsBtn}>
            <Text style={s.gpsText}>{gps ? `📍 ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}` : "📍 Joylashuvni yuborish"}</Text>
          </TouchableOpacity>
          <Input label="Ish vaqti" value={ishVaqti} onChangeText={setIshVaqti} placeholder="09:00–21:00" />
        </Card>
      )}

      <Card>
        <Text style={s.h2}>Obuna to'lovi{tarif ? ` — ${money(tarif.oylik_narx)}` : ""}</Text>
        {usullar.length === 0 && <Text style={s.muted}>Platforma to'lov usullari hozircha yo'q.</Text>}
        {usullar.map((u) => (
          <View key={u.id} style={s.usul}>
            <View style={{ flex: 1 }}>
              <Text style={s.tarifNomi}>{u.nomi}</Text>
              {u.egasi ? <Text style={s.muted}>{u.egasi}</Text> : null}
              {u.qiymat ? (
                <TouchableOpacity onPress={async () => { await Clipboard.setStringAsync(u.qiymat!); Alert.alert("✅ Nusxalandi", u.qiymat!); }}>
                  <Text style={s.qiymat}>{u.qiymat}  ⧉</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            {u.qr_rasm_url ? <Image source={{ uri: toliqUrl(u.qr_rasm_url)! }} style={s.qr} /> : null}
          </View>
        ))}
        <TouchableOpacity style={s.chekBtn} onPress={async () => { const a = await pickImage(false); if (a) setChek(a); }}>
          {chek ? <Image source={{ uri: chek.uri }} style={s.chekImg} /> : <Text style={s.gpsText}>🧾 Chek rasmini yuklash</Text>}
        </TouchableOpacity>
      </Card>

      <PrimaryButton label="Arizani yuborish" onPress={yubor} busy={busy} tone="store" />

      {mine.length > 0 && (
        <View style={{ marginTop: spacing.xl }}>
          <Text style={s.h2}>Mening arizalarim</Text>
          {mine.map((m) => {
            const [text, tone] = HOLAT[m.holat] || [m.holat, "warn"];
            return (
              <Card key={m.id}>
                <Text style={s.tarifNomi}>{m.dokon_nomi} · {m.tarif_turi.toUpperCase()}</Text>
                <Badge text={text} tone={tone as any} />
                {m.holat === "kutilmoqda" && !m.chek_rasm_url && (
                  <TouchableOpacity onPress={() => chekKeyin(m.id)} style={[s.gpsBtn, { marginTop: 8 }]}><Text style={s.gpsText}>🧾 Chek yuklash</Text></TouchableOpacity>
                )}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: font.h1, fontWeight: "900", color: colors.text, marginBottom: spacing.md },
  h2: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginBottom: 8 },
  muted: { color: colors.textMuted, fontSize: font.small },
  hint: { color: colors.textMuted, fontSize: font.tiny },
  tarif: { flexDirection: "row", alignItems: "center", backgroundColor: colors.bg, borderRadius: radius.lg, padding: 14, marginBottom: 8, ...border.hair },
  tarifOn: { borderColor: colors.brand, borderWidth: 2, backgroundColor: colors.brandSoft },
  tarifNomi: { color: colors.text, fontWeight: "800", fontSize: font.body },
  narx: { color: colors.brandDark, fontWeight: "900" },
  imgRow: { flexDirection: "row", gap: 10 },
  gpsBtn: { height: 46, borderRadius: radius.md, backgroundColor: colors.infoSoft, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  gpsText: { color: colors.info, fontWeight: "800" },
  usul: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  qiymat: { color: colors.brandDark, fontWeight: "800", marginTop: 2 },
  qr: { width: 72, height: 72, borderRadius: radius.sm },
  chekBtn: { height: 120, marginTop: 12, borderRadius: radius.md, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  chekImg: { width: "100%", height: "100%" },
  tgDoira: { width: 64, height: 64, borderRadius: 32, backgroundColor: "#229ED9", alignItems: "center", justifyContent: "center" },
  tgBtn: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: "#229ED9", borderRadius: radius.lg, height: 54 },
  tgBtnText: { color: "#fff", fontWeight: "900", fontSize: 15 },
  tgLink: { color: "#229ED9", fontWeight: "800" },
});
