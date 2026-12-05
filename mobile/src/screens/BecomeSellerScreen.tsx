/**
 * Sotuvchi bo'lish — bosqichma-bosqich (har bosqich alohida sahifa).
 *
 *   0. Tarif tanlash: har bir tarif (Lite / Pro / Kafe) haqida qisqa ma'lumot va farqlari.
 *   LITE:  Shaxsiy ma'lumot (F.I.Sh., email — ixtiyoriy) → Pasport (oldi/orqa, galereyadan)
 *          → Selfi pasport bilan (faqat kamera, «online») → To'lov + chek → «Tasdiqlashni kuting».
 *   PRO:  Shaxsiy → Pasport → Selfi → «Magazin yoki Oshxona» tanlovi → Magazin/Oshxona ma'lumotlari
 *         (nomi, egasi, manzil, ish vaqti, telefon)
 *          → Rasm va logotip (ixtiyoriy; logotip bo'lmasa — bosh harflar) → To'lov + chek → kutish.
 *   Do'kon panelidan: «yangilash» — faqat to'lov; «pro_otish» — Magazin → Rasmlar → To'lov.
 *
 * Telegram ulanmagan bo'lsa — avval ulash (backend ham 403 qaytaradi).
 * Backend: GET /api/tariflar, GET /api/platform/tolov-usullari, GET /api/super-admin/seller-requests/mine,
 *          POST /api/super-admin/seller-requests, POST /api/super-admin/seller-requests/{id}/chek.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { View, StyleSheet, TouchableOpacity, Alert, Image, ActivityIndicator, ScrollView } from "react-native";
import { Text } from "../ui/Matn";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "../ui/Ikonka";
import * as Clipboard from "expo-clipboard";
import { api, money, xatoMatni } from "../api";
import { colors, radius, spacing, font, tracking, border, shadow } from "../theme";
import { useAuth } from "../auth/AuthContext";
import { useTelegramAuth } from "../auth/useTelegramAuth";
import { TolovUsuli, toliqUrl } from "../types";
import { Loader } from "./panels/PanelUI";
import { Input, ImageField, PrimaryButton, Badge } from "../ui/Form";
import { DokonLogotip } from "../ui/StoreLogo";
import TarifTanlash, { Tarif } from "./TarifTanlash";
import { pickImage, uploadImage, uploadChek, Picked } from "../upload";
import { joriyJoy } from "../location";

const TG = "#229ED9";
type Sorov = { id: number; sorov_turi: string; tarif_turi: string; dokon_nomi: string; holat: string; chek_rasm_url: string | null };
type Qadam = "tanlash" | "shaxs" | "pasport" | "selfi" | "tur" | "dokon" | "rasmlar" | "tolov" | "yuborildi";
type DokonTuri = "magazin" | "kafe";

const HOLAT: Record<string, [string, "ok" | "warn" | "bad"]> = {
  kutilmoqda: ["⏳ Ko'rib chiqilmoqda", "warn"], tasdiqlandi: ["✅ Tasdiqlandi", "ok"], rad_etildi: ["❌ Rad etildi", "bad"],
};

const QADAM_NOMI: Record<Qadam, string> = {
  tanlash: "Obunani tanlang", shaxs: "Shaxsiy ma'lumot", pasport: "Pasport", selfi: "Pasport bilan selfi", tur: "Nima ochmoqchisiz?",
  dokon: "Magazin ma'lumotlari", rasmlar: "Rasm va logotip", tolov: "Obuna to'lovi", yuborildi: "Yuborildi",
};

const TARIF_KO: Record<string, { rang: string; fon: string; belgi: string; afzallik: string[] }> = {
  lite: {
    rang: colors.text, fon: colors.secondaryBg, belgi: "LITE",
    afzallik: ["Tovarlaringiz umumiy katalogda chiqadi", "Tez ro'yxatdan o'tish: ism va pasport", "Alohida magazin sahifasi yo'q"],
  },
  pro: {
    rang: "#fff", fon: colors.brand, belgi: "PRO",
    afzallik: ["Katalog tepasida o'z magazin kartochkangiz", "Alohida magazin sahifasi: rasm, logotip, manzil, ish vaqti, telefon", "Xaridor magazinga kirib tovar tanlaydi"],
  },
  kafe: {
    rang: colors.store, fon: colors.storeSoft, belgi: "KAFE",
    afzallik: ["«Taomlar» bo'limida oshxonangiz kartochkasi", "Menyu, Ochiq/Yopiq holati, tayyorlanish vaqti", "Oshxona sahifasi: rasm, logotip, manzil"],
  },
};

function qadamlar(turi: string, sorovTuri: string): Qadam[] {
  const toliq = turi === "pro" || turi === "kafe";
  if (sorovTuri === "yangilash") return ["tolov"];
  if (sorovTuri === "pro_otish") return ["dokon", "rasmlar", "tolov"];
  if (turi === "pro") return ["shaxs", "pasport", "selfi", "tur", "dokon", "rasmlar", "tolov"];
  return toliq ? ["shaxs", "pasport", "selfi", "dokon", "rasmlar", "tolov"] : ["shaxs", "pasport", "selfi", "tolov"];
}

/** Yuklangan maxfiy rasm URL'i -> telefondagi nusxasi (bosqichlar orasida qaytilganda ham ko'rinsin). */
const korinishlar = new Map<string, string>();

/** Rasm joyi: bosilsa galereya yoki kamera ochiladi, rasm darhol (maxfiy) yuklanadi. */
function RasmJoy({ label, value, onChange, kamera = false, katta = false }: {
  label: string; value: string | null; onChange: (u: string) => void; kamera?: boolean; katta?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const korinish = value ? korinishlar.get(value) || null : null;
  async function tanla() {
    const a = await pickImage(kamera, false);
    if (!a) return;
    setBusy(true);
    const url = await uploadImage(a, true);
    setBusy(false);
    if (url) { korinishlar.set(url, a.uri); onChange(url); }
  }
  return (
    <TouchableOpacity style={[s.rasmJoy, katta && { aspectRatio: 3 / 4 }, !!value && s.rasmJoyOk]} onPress={tanla} activeOpacity={0.8}>
      {busy ? <ActivityIndicator color={colors.brand} />
        : korinish ? <Image source={{ uri: korinish }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        : (
          <View style={{ alignItems: "center", gap: 6, padding: 8 }}>
            <Ionicons name={kamera ? "camera-outline" : "image-outline"} size={28} color={colors.textMuted} />
            <Text style={s.rasmJoyText}>{label}</Text>
            <Text style={s.rasmJoyIzoh}>{kamera ? "Kamerani ochish" : "Galereyadan tanlash"}</Text>
          </View>
        )}
      {!!value && !busy && <View style={s.rasmOk}><Ionicons name="checkmark" size={14} color="#fff" /></View>}
    </TouchableOpacity>
  );
}

export default function BecomeSellerScreen({ route, navigation }: any) {
  const { user } = useAuth();
  // Do'kon panelidan kelinsa (yangilash / pro_otish) — parametrda; aks holda tarif sahifasida tanlanadi.
  const parSorov: string | undefined = route?.params?.sorov_turi;
  const [sorovTuri, setSorovTuri] = useState<string>(parSorov || "yangi");
  const tg = useTelegramAuth("ulash");
  const [tariflar, setTariflar] = useState<Tarif[]>([]);
  const [usullar, setUsullar] = useState<TolovUsuli[]>([]);
  const [mine, setMine] = useState<Sorov[]>([]);
  const [loading, setLoading] = useState(true);
  const [tarif, setTarif] = useState<Tarif | null>(null);
  const [qadam, setQadam] = useState<Qadam>("tanlash");
  // shaxs
  const [fish, setFish] = useState(user?.ism || "");
  const [email, setEmail] = useState(user?.email || "");
  // pasport + selfi (maxfiy URL'lar)
  const [oldi, setOldi] = useState<string | null>(null);
  const [orqa, setOrqa] = useState<string | null>(null);
  const [selfi, setSelfi] = useState<string | null>(null);
  // magazin
  const [dokonNomi, setDokonNomi] = useState("");
  const [egasi, setEgasi] = useState("");
  const [manzil, setManzil] = useState("");
  const [ishVaqti, setIshVaqti] = useState("");
  const [tel, setTel] = useState(user?.tel || "");
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [rasm, setRasm] = useState<string | null>(null);
  const [logotip, setLogotip] = useState<string | null>(null);
  // to'lov
  const [chek, setChek] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [t, u, m] = await Promise.all([
      api<Tarif[]>("/api/tariflar"),
      api<TolovUsuli[]>("/api/platform/tolov-usullari"),
      api<Sorov[]>("/api/super-admin/seller-requests/mine"),
    ]);
    // Tarif turi har doim kichik harf bilan («Pro» → «pro»).
    const list = (t.ok && Array.isArray(t.data) ? t.data : []).map((x) => ({ ...x, turi: String(x.turi || "").trim().toLowerCase() }));
    setTariflar(list);
    setUsullar(u.ok && Array.isArray(u.data) ? u.data : []);
    setMine(m.ok && Array.isArray(m.data) ? m.data : []);
    // Do'kon panelidan kelinsa tarif oldindan tanlangan bo'ladi — tanlash sahifasi o'tkazib yuboriladi.
    const want = route?.params?.tarif_turi as string | undefined;
    if (parSorov && parSorov !== "yangi" && want) {
      const t0 = list.find((x) => x.turi === want.toLowerCase()) || null;
      if (t0) { setTarif(t0); setQadam((q) => (q === "tanlash" ? qadamlar(t0.turi, parSorov)[0] : q)); }
    }
    setLoading(false);
  }, [route?.params?.tarif_turi, parSorov]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => {
    if (!user) return;
    setFish((v) => v || user.ism || "");
    setEmail((v) => v || user.email || "");
    setTel((v) => v || user.tel || "");
  }, [user]);

  const turi = tarif?.turi || "lite";
  // Pro ichida «Magazin yoki Oshxona» tanlanadi; yangilashda — mavjud do'kon turi.
  const [dokonTuri, setDokonTuri] = useState<DokonTuri | null>(
    parSorov === "yangilash" && user?.obunalar?.[0]?.turi === "kafe" ? "kafe" : null);
  const kafe = turi === "kafe" || dokonTuri === "kafe";
  const royxat = useMemo(() => qadamlar(turi, sorovTuri), [turi, sorovTuri]);
  const indeks = royxat.indexOf(qadam);

  function orqaga(): boolean {
    if (qadam === "tanlash" || qadam === "yuborildi") return false;
    if (indeks > 0) setQadam(royxat[indeks - 1]);
    else if (!parSorov) setQadam("tanlash");
    else return false;
    return true;
  }
  // Telefonning «orqaga» tugmasi ham oldingi bosqichga qaytaradi.
  useEffect(() => navigation.addListener("beforeRemove", (e: any) => {
    if (orqaga()) e.preventDefault();
  }));

  // Do'koni bor sotuvchi uchun bu sahifa — obunani boshqarish.
  const dokonEgasi = (user?.obunalar?.length || 0) > 0;
  useLayoutEffect(() => {
    navigation.setOptions({ title: dokonEgasi ? "💳 Obuna va tariflar" : "🏪 Sotuvchi bo'lish" });
  }, [navigation, dokonEgasi]);

  if (loading) return <Loader />;

  if (!user?.telegram_id) {
    return (
      <ScrollView style={s.container} contentContainerStyle={s.ichi}>
        <View style={[s.karta, { alignItems: "center", paddingVertical: 28 }]}>
          <View style={s.tgDoira}><Ionicons name="paper-plane" size={30} color="#fff" /></View>
          <Text style={[s.sarlavha, { textAlign: "center", marginTop: spacing.md }]}>Avval Telegramni ulang</Text>
          <Text style={[s.izoh, { textAlign: "center", lineHeight: 19 }]}>
            Sotuvchi bo'lish (Lite / Pro obuna) faqat Telegram ulangan hisob bilan mumkin.
            Buyurtmalar haqidagi xabarlar sizga ARZON boti orqali bir zumda keladi, raqamingiz esa tasdiqlanadi.
          </Text>
          <View style={{ height: spacing.lg }} />
          {tg.kutilmoqda ? (
            <View style={{ alignItems: "center", gap: 10 }}>
              <ActivityIndicator color={TG} />
              <Text style={s.izoh}>Telegram'da «📱 Raqamni ulashish» tugmasini bosing…</Text>
              <TouchableOpacity onPress={tg.botniOch}><Text style={s.tgLink}>Telegramni qayta ochish</Text></TouchableOpacity>
              <TouchableOpacity onPress={tg.bekor}><Text style={s.izoh}>Bekor qilish</Text></TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={s.tgBtn} onPress={tg.boshla} disabled={tg.boshlanmoqda} activeOpacity={0.85}>
              {tg.boshlanmoqda ? <ActivityIndicator color="#fff" /> : <Ionicons name="paper-plane" size={18} color="#fff" />}
              <Text style={s.tgBtnText}>Telegramni ulash</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    );
  }

  // ───────── har bir bosqichni tekshirish ─────────
  function tekshir(): string | null {
    switch (qadam) {
      case "shaxs": return fish.trim().length < 3 ? "Ism va familiyangizni kiriting." : null;
      case "pasport": return !oldi || !orqa ? "Pasportning oldi va orqa rasmini yuklang." : null;
      case "selfi": return !selfi ? "Pasportni ushlab, kamera orqali selfi oling." : null;
      case "tur": return !dokonTuri ? "Magazin yoki oshxonani tanlang." : null;
      case "dokon":
        if (!dokonNomi.trim()) return `${kafe ? "Oshxona" : "Magazin"} nomini kiriting.`;
        if (!manzil.trim()) return "Manzilni kiriting.";
        if (!ishVaqti.trim()) return "Ish vaqtini kiriting.";
        if (!tel.trim()) return "Bog'lanish raqamini kiriting.";
        return null;
      default: return null;
    }
  }
  function keyingi() {
    const xato = tekshir();
    if (xato) return Alert.alert("Diqqat", xato);
    if (indeks < royxat.length - 1) setQadam(royxat[indeks + 1]);
  }
  function tanla(t: Tarif, st: string) {
    setSorovTuri(st);
    setTarif(t);
    // Lite — faqat magazin; Pro'da tanlov «tur» qadamida qilinadi.
    if (t.turi !== "pro") setDokonTuri(t.turi === "kafe" ? "kafe" : "magazin");
    else if (st !== "yangi") setDokonTuri(null);
    setQadam(qadamlar(t.turi, st)[0]);
  }

  async function joylashuv() {
    const j = await joriyJoy();
    if (!j) return Alert.alert("Ruxsat kerak", "Joylashuvga ruxsat bering.");
    setGps({ lat: j.lat, lng: j.lng });
    if (j.manzil && !manzil) setManzil(j.manzil);
  }

  async function yubor() {
    if (!tarif) return;
    if (!chek) return Alert.alert("Chek", "To'lov chekining rasmini yuklang.");
    setBusy(true);
    const toliq = turi === "pro" || turi === "kafe";
    const { ok, status, data } = await api<{ id: number }>("/api/super-admin/seller-requests", {
      method: "POST",
      body: {
        sorov_turi: sorovTuri, tarif_id: tarif.id, tarif_turi: turi, dokon_turi: kafe ? "kafe" : "magazin",
        fish: fish.trim() || user?.ism || "-", email: email.trim() || null,
        tel: toliq ? tel.trim() || null : null,
        dokon_nomi: toliq ? dokonNomi.trim() || null : null,
        boshqaruvchi_ismi: toliq ? egasi.trim() || fish.trim() || null : null,
        manzil: toliq ? manzil.trim() || null : null, ish_vaqti: toliq ? ishVaqti.trim() || null : null,
        dokon_rasm_url: toliq ? rasm : null, logotip_url: toliq ? logotip : null,
        lokatsiya_lat: gps?.lat ?? null, lokatsiya_lng: gps?.lng ?? null,
        pasport_oldi_url: oldi, pasport_orqa_url: orqa, selfi_pasport_url: selfi,
      },
    });
    if (!ok || !data) { setBusy(false); return Alert.alert("Yuborilmadi", xatoMatni(status, data)); }
    const c = await uploadChek(`/api/super-admin/seller-requests/${data.id}/chek`, chek);
    setBusy(false);
    if (!c.ok) Alert.alert("Chek yuklanmadi", "Ariza yuborildi, lekin chek yuklanmadi. «Sotuvchi bo'lish» sahifasidagi arizalar ro'yxatidan qayta yuklang.");
    setQadam("yuborildi");
    load();
  }

  async function chekKeyin(id: number) {
    const a = await pickImage(false);
    if (!a) return;
    const c = await uploadChek(`/api/super-admin/seller-requests/${id}/chek`, a);
    Alert.alert(c.ok ? "✅ Chek yuklandi" : "Yuklanmadi", c.ok ? "" : xatoMatni(c.status, c.data));
    load();
  }

  // ───────── 0. Tarif tanlash ─────────
  if (qadam === "tanlash") {
    const joriy = (user.obunalar?.[0]?.tarif_turi || "").toLowerCase() || null;
    const arizalar = mine.length > 0 && (
      <View style={{ marginTop: spacing.xl }}>
        <Text style={s.bolim}>Mening arizalarim</Text>
        {mine.map((m) => {
          const [text, tone] = HOLAT[m.holat] || [m.holat, "warn" as const];
          return (
            <View key={m.id} style={s.arizaQator}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.arizaNom} numberOfLines={1}>{m.dokon_nomi} · {String(m.tarif_turi).toUpperCase()}</Text>
                <Badge text={text} tone={tone} />
              </View>
              {m.holat === "kutilmoqda" && !m.chek_rasm_url && (
                <TouchableOpacity onPress={() => chekKeyin(m.id)} style={s.ikkinchiBtn}><Text style={s.ikkinchiText}>🧾 Chek</Text></TouchableOpacity>
              )}
            </View>
          );
        })}
      </View>
    );
    return (
      <TarifTanlash tariflar={tariflar} joriy={joriy} kutilmoqda={mine.some((m) => m.holat === "kutilmoqda")}
        onTanla={tanla} pastki={arizalar} />
    );
  }

  // ───────── Yakun: tasdiqlashni kuting ─────────
  if (qadam === "yuborildi") {
    return (
      <View style={[s.container, { justifyContent: "center", padding: spacing.xl }]}>
        <View style={[s.karta, { alignItems: "center", paddingVertical: 36 }]}>
          <View style={s.okDoira}><Ionicons name="checkmark" size={40} color="#fff" /></View>
          <Text style={[s.katta, { textAlign: "center", marginTop: spacing.lg }]}>Arizangiz yuborildi</Text>
          <Text style={[s.izoh, { textAlign: "center", lineHeight: 20 }]}>
            Tasdiqlashni kuting. Super-admin pasport va to'lov chekini tekshiradi. Tasdiqlansa, Telegram'ga xabar keladi
            va profilingizda «Sotuvchi bo'lish» o'rnida «{kafe ? "Oshxona" : "Magazin"} boshqaruvi» bo'limi paydo bo'ladi.
          </Text>
          <View style={{ height: spacing.xl, alignSelf: "stretch" }} />
          <View style={{ alignSelf: "stretch" }}>
            <PrimaryButton label="Profilga qaytish" onPress={() => navigation.goBack()} tone="store" />
          </View>
        </View>
      </View>
    );
  }

  // ───────── Bosqichlar ─────────
  const ko = TARIF_KO[turi] || TARIF_KO.lite;
  const oxirgi = qadam === "tolov";
  return (
    <View style={s.container}>
      <View style={s.progressQuti}>
        <View style={s.progressBosh}>
          <View style={[s.belgi, { backgroundColor: ko.fon }]}><Text style={[s.belgiText, { color: ko.rang }]}>{ko.belgi}</Text></View>
          <Text style={s.progressText}>{indeks + 1}-qadam / {royxat.length}</Text>
        </View>
        <View style={s.progressYol}>
          {royxat.map((q, i) => <View key={q} style={[s.progressBolak, i <= indeks && { backgroundColor: colors.brand }]} />)}
        </View>
      </View>

      <ScrollView contentContainerStyle={s.ichi} keyboardShouldPersistTaps="handled">
        <Text style={s.katta}>{qadam === "dokon" && kafe ? "Oshxona ma'lumotlari" : QADAM_NOMI[qadam]}</Text>

        {qadam === "shaxs" && (
          <View style={s.karta}>
            <Input label="Ism va familiya" value={fish} onChangeText={setFish} placeholder="Familiya Ism" />
            <Input label="Elektron pochta (ixtiyoriy)" value={email} onChangeText={setEmail} placeholder="pochta@mail.uz"
              keyboardType="email-address" autoCapitalize="none" />
            {!!user.tel && (
              <View style={s.tasdiq}>
                <Ionicons name={user.tel_tasdiqlangan ? "checkmark-circle" : "call-outline"} size={15}
                  color={user.tel_tasdiqlangan ? colors.store : colors.textMuted} />
                <Text style={[s.tasdiqText, !user.tel_tasdiqlangan && { color: colors.textMuted }]}>
                  Telefon: {user.tel}{user.tel_tasdiqlangan ? " (Telegram orqali tasdiqlangan)" : ""}
                </Text>
              </View>
            )}
          </View>
        )}

        {qadam === "pasport" && (
          <View style={s.karta}>
            <Text style={[s.izoh, { marginBottom: spacing.md }]}>Pasportning oldi va orqa tomonini galereyadan tanlang. Matn aniq o'qilsin.</Text>
            <View style={s.ikkiRasm}>
              <View style={{ flex: 1 }}><RasmJoy label="Pasport oldi" value={oldi} onChange={setOldi} /></View>
              <View style={{ flex: 1 }}><RasmJoy label="Pasport orqa" value={orqa} onChange={setOrqa} /></View>
            </View>
            <Text style={s.maxfiy}>🔒 Rasmlar maxfiy saqlanadi — faqat super-admin ko'ra oladi.</Text>
          </View>
        )}

        {qadam === "selfi" && (
          <View style={s.karta}>
            <Text style={[s.izoh, { marginBottom: spacing.md }]}>
              Pasportni yuzingiz yonida ushlab, hozir kamera orqali suratga oling. Galereyadagi rasm qabul qilinmaydi.
            </Text>
            <View style={{ width: "70%", alignSelf: "center" }}>
              <RasmJoy label="Pasport bilan selfi" value={selfi} onChange={setSelfi} kamera katta />
            </View>
            <Text style={s.maxfiy}>🔒 Rasm maxfiy saqlanadi.</Text>
          </View>
        )}

        {qadam === "tur" && (
          <View style={{ gap: spacing.md }}>
            <Text style={s.izoh}>Pro tarifida magazin ham, oshxona ham ochish mumkin. Keyingi qadamlar tanlovingizga moslashadi.</Text>
            {([
              ["magazin", "storefront", colors.brand, colors.brandSoft, "Magazin", "Kiyim, texnika, uy-ro'zg'or va boshqa tovarlar",
                ["Katalog tepasida magazin kartochkangiz", "Alohida magazin sahifasi", "O'lcham, rang, chegirma bilan tovarlar"]],
              ["kafe", "restaurant", colors.store, colors.storeSoft, "Oshxona / Kafe", "Taomlar, ichimliklar, fast-food",
                ["«Taomlar» bo'limida oshxonangiz kartochkasi", "Menyu, porsiya, tayyorlanish vaqti", "Ochiq/Yopiq holatini o'zingiz boshqarasiz"]],
            ] as const).map(([key, ikon, rang, fon, nom, izoh, bandlar]) => {
              const on = dokonTuri === key;
              return (
                <TouchableOpacity key={key} activeOpacity={0.85} onPress={() => setDokonTuri(key)}
                  style={[s.karta, s.turKarta, on && { borderColor: rang, borderWidth: 2 }]}>
                  <View style={s.turBosh}>
                    <View style={[s.turIkon, { backgroundColor: fon }]}><Ionicons name={ikon} size={26} color={rang} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.turNom}>{nom}</Text>
                      <Text style={s.izoh}>{izoh}</Text>
                    </View>
                    <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={24} color={on ? rang : colors.textFaint} />
                  </View>
                  {bandlar.map((b) => (
                    <View key={b} style={s.turBand}>
                      <Ionicons name="checkmark" size={15} color={rang} />
                      <Text style={s.turBandText}>{b}</Text>
                    </View>
                  ))}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {qadam === "dokon" && (
          <View style={s.karta}>
            <Input label={`${kafe ? "Oshxona" : "Magazin"} nomi`} value={dokonNomi} onChangeText={setDokonNomi} placeholder={kafe ? "Masalan: Lavash House" : "Masalan: Zamon Moda"} />
            <Input label={`${kafe ? "Oshxona" : "Magazin"} egasi`} value={egasi} onChangeText={setEgasi} placeholder={fish || "Ism Familiya"} />
            <Input label="Manzil" value={manzil} onChangeText={setManzil} placeholder="Shahar, ko'cha, uy" />
            <TouchableOpacity onPress={joylashuv} style={s.ikkinchiBtn}>
              <Text style={s.ikkinchiText}>{gps ? `📍 ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)} (yangilash)` : "📍 Joylashuvni xaritaga qo'shish"}</Text>
            </TouchableOpacity>
            <Input label="Ish vaqti" value={ishVaqti} onChangeText={setIshVaqti} placeholder="09:00 – 21:00" />
            <Input label="Bog'lanish raqami" value={tel} onChangeText={setTel} placeholder="+998 90 123 45 67" keyboardType="phone-pad" />
          </View>
        )}

        {qadam === "rasmlar" && (
          <View style={s.karta}>
            <Text style={[s.izoh, { marginBottom: spacing.md }]}>Ikkalasi ham ixtiyoriy — keyin do'kon profilidan ham qo'shish mumkin.</Text>
            <View style={s.ikkiRasm}>
              <ImageField label={`${kafe ? "Oshxona" : "Magazin"} rasmi`} value={rasm} onChange={setRasm} kvadrat size={124} />
              <ImageField label="Logotip" value={logotip} onChange={setLogotip} dumaloq size={96} />
            </View>
            <View style={s.korinish}>
              <DokonLogotip uri={logotip} nomi={dokonNomi || fish} size={52} />
              <View style={{ flex: 1 }}>
                <Text style={s.korinishNom} numberOfLines={1}>{dokonNomi || (kafe ? "Oshxona nomi" : "Magazin nomi")}</Text>
                <Text style={s.izoh}>{logotip ? "Katalogda shunday ko'rinadi" : "Logotip bo'lmasa — nomning bosh harflari chiqadi"}</Text>
              </View>
            </View>
          </View>
        )}

        {qadam === "tolov" && tarif && (
          <>
            <View style={[s.karta, s.summa]}>
              <Text style={s.izoh}>{tarif.nomi} · 1 oy</Text>
              <Text style={s.summaText}>{money(tarif.oylik_narx)} so'm</Text>
            </View>
            <View style={s.karta}>
              <Text style={s.bolimKichik}>To'lov ma'lumotlari</Text>
              {usullar.length === 0 && <Text style={s.izoh}>Platforma to'lov usullari hozircha yo'q.</Text>}
              {usullar.map((u) => (
                <View key={u.id ?? u.nomi} style={s.usul}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.tarifNom}>{u.nomi}</Text>
                    {u.egasi ? <Text style={s.izoh}>{u.egasi}</Text> : null}
                    {u.qiymat ? (
                      <TouchableOpacity onPress={async () => { await Clipboard.setStringAsync(u.qiymat!); Alert.alert("✅ Nusxalandi", u.qiymat!); }}>
                        <Text style={s.qiymat}>{u.qiymat}  ⧉</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  {u.qr_rasm_url ? <Image source={{ uri: toliqUrl(u.qr_rasm_url)! }} style={s.qr} /> : null}
                </View>
              ))}
            </View>
            <View style={s.karta}>
              <Text style={s.bolimKichik}>To'lov cheki</Text>
              <TouchableOpacity style={s.chekBtn} onPress={async () => { const a = await pickImage(false); if (a) setChek(a); }}>
                {chek ? <Image source={{ uri: chek.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  : <View style={{ alignItems: "center", gap: 6 }}>
                      <Ionicons name="receipt-outline" size={30} color={colors.textMuted} />
                      <Text style={s.rasmJoyText}>Chek rasmini yuklash</Text>
                    </View>}
              </TouchableOpacity>
            </View>
          </>
        )}
      </ScrollView>

      <View style={s.pastki}>
        <TouchableOpacity style={s.orqagaBtn} onPress={() => { if (!orqaga()) navigation.goBack(); }}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          {oxirgi
            ? <PrimaryButton label="Arizani yuborish" onPress={yubor} busy={busy} tone="store" />
            : <PrimaryButton label="Keyingi" onPress={keyingi} />}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  ichi: { padding: spacing.lg, paddingBottom: 40 },
  karta: { backgroundColor: colors.bg, borderRadius: 22, padding: spacing.lg, marginBottom: spacing.md, ...border.hair, ...shadow.sm },
  proKarta: { borderColor: colors.brand, borderWidth: 1.5 },
  katta: { fontSize: font.h1, fontWeight: "900", color: colors.text, letterSpacing: tracking.h1, marginBottom: 6 },
  sarlavha: { fontSize: font.h2, fontWeight: "900", color: colors.text },
  izoh: { color: colors.textMuted, fontSize: font.small },
  turKarta: { marginBottom: 0, gap: 6 },
  turBosh: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  turIkon: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  turNom: { fontSize: font.h3, fontWeight: "900", color: colors.text },
  turBand: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: 4 },
  turBandText: { flex: 1, color: colors.text, fontSize: font.small + 1 },
  arizaQator: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.bg, borderRadius: 18, padding: spacing.md, marginBottom: spacing.sm, ...border.hair },
  arizaNom: { fontWeight: "800", color: colors.text, fontSize: font.body },
  bolim: { fontSize: font.small, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: spacing.sm, marginLeft: 4 },
  bolimKichik: { fontSize: font.body, fontWeight: "900", color: colors.text, marginBottom: spacing.sm },

  tarifBosh: { flexDirection: "row", alignItems: "center", gap: 10 },
  belgi: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  belgiText: { fontSize: 11, fontWeight: "900", letterSpacing: 0.8 },
  tarifNom: { flex: 1, color: colors.text, fontWeight: "800", fontSize: font.body },
  narxQator: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: spacing.md, marginBottom: spacing.sm },
  narx: { fontSize: 28, fontWeight: "900", color: colors.text, letterSpacing: tracking.hero },
  narxIzoh: { color: colors.textMuted, fontWeight: "700" },
  afzallik: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 6 },
  afzallikText: { flex: 1, color: colors.text, fontSize: font.small + 1, lineHeight: 18 },
  tavsif: { marginTop: spacing.md, color: colors.textMuted, fontSize: font.small, fontStyle: "italic", lineHeight: 18 },

  progressQuti: { backgroundColor: colors.bg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.lineSoft, gap: 10 },
  progressBosh: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  progressText: { color: colors.textMuted, fontWeight: "800", fontSize: font.small },
  progressYol: { flexDirection: "row", gap: 6 },
  progressBolak: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.lineSoft },

  tasdiq: { flexDirection: "row", alignItems: "center", gap: 6 },
  tasdiqText: { color: colors.store, fontWeight: "700", fontSize: font.small, flexShrink: 1 },
  ikkiRasm: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
  rasmJoy: { aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1.5, borderColor: colors.line, borderStyle: "dashed" },
  rasmJoyOk: { borderStyle: "solid", borderColor: colors.store },
  rasmJoyText: { color: colors.text, fontWeight: "800", fontSize: font.small, textAlign: "center" },
  rasmJoyIzoh: { color: colors.textMuted, fontSize: font.tiny },
  rasmOk: { position: "absolute", top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.store, alignItems: "center", justifyContent: "center" },
  maxfiy: { color: colors.textMuted, fontSize: font.tiny, marginTop: spacing.md },
  korinish: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.bgSoft },
  korinishNom: { color: colors.text, fontWeight: "900", fontSize: font.body },

  summa: { alignItems: "center", gap: 4 },
  summaText: { fontSize: 30, fontWeight: "900", color: colors.text, letterSpacing: tracking.hero },
  usul: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  qiymat: { color: colors.brandDark, fontWeight: "800", marginTop: 2 },
  qr: { width: 72, height: 72, borderRadius: radius.sm },
  chekBtn: { height: 160, borderRadius: radius.lg, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1.5, borderColor: colors.line, borderStyle: "dashed" },

  ikkinchiBtn: { height: 46, borderRadius: radius.md, backgroundColor: colors.infoSoft, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  ikkinchiText: { color: colors.info, fontWeight: "800" },
  pastki: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  orqagaBtn: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
  okDoira: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.store, alignItems: "center", justifyContent: "center" },

  tgDoira: { width: 64, height: 64, borderRadius: 32, backgroundColor: TG, alignItems: "center", justifyContent: "center" },
  tgBtn: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: TG, borderRadius: radius.lg, height: 54 },
  tgBtnText: { color: "#fff", fontWeight: "900", fontSize: 15 },
  tgLink: { color: TG, fontWeight: "800" },
});
