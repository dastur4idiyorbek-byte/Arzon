/**
 * 🎁 Sovg'a aksiyasi (sotuvchi).
 *   1) Nechta kod va «har kod nechta xarid ichidan biriga chiqsin» tanlanadi → ilova 6 belgili kodlar beradi.
 *   2) Sotuvchi kodlarni nusxalab, sovg'a qiladigan narsalariga yopishtiradi (o'zi hal qiladi).
 *   3) Xaridlar orasida kodlar tasodifiy (aralash) chiqadi; mijozga «sovg'a bor» deyiladi, nimaligi aytilmaydi.
 *   4) Mijoz kodni ko'rsatadi → sotuvchi tekshiradi → «Sovg'ani berdim».
 * Backend: /api/admin/stores/{id}/aksiya, /api/admin/aksiya/{id}/tugatish, /api/admin/aksiya-kod/{id}[/berildi].
 */
import React, { useCallback, useState } from "react";
import { View, StyleSheet, Alert, TouchableOpacity, Share, Modal, TextInput } from "react-native";
import { Text } from "../../ui/Matn";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "../../ui/Ikonka";
import * as Clipboard from "expo-clipboard";
import { api, xatoMatni } from "../../api";
import { colors, radius, font, border, spacing } from "../../theme";
import { Screen, Card, Loader, Btn } from "./PanelUI";
import { QrSkaner } from "../../ui/QrSkaner";
import { Input, Chips, Label, PrimaryButton, Badge, sana } from "../../ui/Form";

type Kod = { id: number; kod: string; holat: "kutilmoqda" | "chiqdi" | "berildi" | "bekor"; eslatma: string | null;
  order_id: number | null; mijoz_ism: string | null; chiqqan_vaqt: string | null; berilgan_vaqt: string | null };
type Aksiya = { id: number; holat: string; kodlar_soni: number; oraliq: number; jami_xarid: number; hisoblagich: number;
  soni: Record<string, number>; ogohlantirishlar: { vaqt: string; matn: string }[]; yaratilgan_vaqt: string | null; kodlar: Kod[] };

const SONLAR = ["1", "3", "5", "10"];
const ORALIQLAR = ["3", "5", "10", "20"];
const HOLAT: Record<Kod["holat"], [string, "info" | "ok" | "warn" | "bad"]> = {
  kutilmoqda: ["⏳ Kutilmoqda", "info"], chiqdi: ["🎉 Mijozga chiqdi", "warn"], berildi: ["✅ Berildi", "ok"], bekor: ["Bekor", "bad"],
};

export default function AdminAksiyaScreen({ route }: any) {
  const { storeId, storeNomi } = route.params;
  const [faol, setFaol] = useState<Aksiya | null>(null);
  const [loading, setLoading] = useState(true);
  const [son, setSon] = useState("5");
  const [sonBoshqa, setSonBoshqa] = useState("");
  const [oraliq, setOraliq] = useState("10");
  const [oraliqBoshqa, setOraliqBoshqa] = useState("");
  const [busy, setBusy] = useState(false);
  const [tekshirKod, setTekshirKod] = useState("");
  const [skaner, setSkaner] = useState(false);
  const [topildi, setTopildi] = useState<Kod | null>(null);
  const [eslatmaKod, setEslatmaKod] = useState<Kod | null>(null);
  const [eslatma, setEslatma] = useState("");

  const load = useCallback(async () => {
    const r = await api<{ faol: Aksiya | null }>(`/api/admin/stores/${storeId}/aksiya`);
    setFaol(r.ok ? r.data?.faol ?? null : null);
    setLoading(false);
  }, [storeId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const kodlarSoni = Number(sonBoshqa || son) || 0;
  const har = Number(oraliqBoshqa || oraliq) || 0;

  async function yarat() {
    if (kodlarSoni < 1 || kodlarSoni > 50) return Alert.alert("Kodlar soni", "1 dan 50 gacha bo'lsin.");
    if (har < 1 || har > 1000) return Alert.alert("Xaridlar soni", "1 dan 1000 gacha bo'lsin.");
    setBusy(true);
    const r = await api<Aksiya>(`/api/admin/stores/${storeId}/aksiya`, { method: "POST", body: { kodlar_soni: kodlarSoni, oraliq: har } });
    setBusy(false);
    if (!r.ok) return Alert.alert("Yaratilmadi", xatoMatni(r.status, r.data));
    setFaol(r.data);
    Alert.alert("🎁 Kodlar tayyor", "Endi kodlarni nusxalab, sovg'a qiladigan narsalaringizga yopishtiring.");
  }

  function matn(kodlar: Kod[]) {
    return `🎁 ${storeNomi || "ARZON"} — sovg'a kodlari\n` + kodlar.map((k, i) => `${i + 1}. ${k.kod}`).join("\n");
  }
  async function nusxa(t: string, izoh = t) {
    await Clipboard.setStringAsync(t);
    Alert.alert("✅ Nusxalandi", izoh);
  }

  async function tekshir(matn = tekshirKod) {
    const k = matn.trim().toUpperCase().replace(/^ARZON(-SOVGA)?:/, "");
    setTekshirKod(k);
    if (k.length !== 6) return Alert.alert("Kod", "6 belgili kodni kiriting.");
    const r = await api<Kod>(`/api/admin/stores/${storeId}/aksiya/tekshir`, { method: "POST", body: { kod: k } });
    if (!r.ok) return Alert.alert("Topilmadi", xatoMatni(r.status, r.data));
    setTopildi(r.data);
  }
  async function berildi(k: Kod) {
    const r = await api<Kod>(`/api/admin/aksiya-kod/${k.id}/berildi`, { method: "POST" });
    if (!r.ok) return Alert.alert("Xatolik", xatoMatni(r.status, r.data));
    setTopildi(null); setTekshirKod(""); load();
    Alert.alert("✅ Sovg'a berildi", `${k.kod} kodi yopildi — qayta ishlatib bo'lmaydi.`);
  }
  async function eslatmaSaqla() {
    if (!eslatmaKod) return;
    const r = await api(`/api/admin/aksiya-kod/${eslatmaKod.id}`, { method: "PATCH", body: { eslatma } });
    setEslatmaKod(null);
    if (r.ok) load(); else Alert.alert("Saqlanmadi", xatoMatni(r.status, r.data));
  }
  function yakunla(a: Aksiya) {
    Alert.alert("Aksiyani yakunlash", "Hali chiqmagan kodlar bekor bo'ladi. Mijozga chiqqan kodlar bo'yicha sovg'a berishingiz kerak.", [
      { text: "Yo'q", style: "cancel" },
      { text: "Yakunlash", style: "destructive", onPress: async () => {
        const r = await api(`/api/admin/aksiya/${a.id}/tugatish`, { method: "POST" });
        if (r.ok) load(); else Alert.alert("Xatolik", xatoMatni(r.status, r.data));
      } },
    ]);
  }

  if (loading) return <Loader />;

  const Qoidalar = (
    <View style={s.qoida}>
      <Text style={s.qoidaSarlavha}>📜 Aksiya qoidalari</Text>
      <Text style={s.qoidaText}>• Sovg'a — xaridga bepul qo'shimcha. Mijozdan hech qanday qo'shimcha to'lov olinmaydi.</Text>
      <Text style={s.qoidaText}>• Aksiya davomida narxni oshirmang va chegirmani olib tashlamang — bu qimor xavfi hisoblanadi, ARZON ma'muriyatiga ogohlantirish boradi.</Text>
      <Text style={s.qoidaText}>• Mijozga chiqqan har bir kod bo'yicha sovg'ani berishingiz shart.</Text>
    </View>
  );

  if (!faol) {
    return (
      <Screen style={{ backgroundColor: colors.bgSoft }}>
        <View style={s.hero}>
          <Text style={s.heroEmoji}>🎁</Text>
          <Text style={s.heroSarlavha}>Sovg'a aksiyasi</Text>
          <Text style={s.heroText}>
            Kodlarni oling va sovg'a qilmoqchi bo'lgan narsalaringizga yopishtiring. Xaridorlarga shu kodlar
            xaridlar orasida aralash chiqadi — «sovg'a bor» deyiladi, nimaligi aytilmaydi. Mijoz kodni ko'rsatib
            sovg'asini oladi.
          </Text>
        </View>
        <Card>
          <Label>Nechta kod kerak?</Label>
          <Chips items={SONLAR.map((k) => ({ key: k, label: `${k} ta` }))} value={sonBoshqa ? null : son}
            onChange={(k) => { setSon(k); setSonBoshqa(""); }} />
          <Input placeholder="Boshqa son (1–50)" value={sonBoshqa} onChangeText={(t) => setSonBoshqa(t.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={2} />

          <Label>Har bir kod nechta xarid ichidan biriga chiqsin?</Label>
          <Chips items={ORALIQLAR.map((k) => ({ key: k, label: `${k} xarid` }))} value={oraliqBoshqa ? null : oraliq}
            onChange={(k) => { setOraliq(k); setOraliqBoshqa(""); }} />
          <Input placeholder="Boshqa son (1–1000)" value={oraliqBoshqa} onChangeText={(t) => setOraliqBoshqa(t.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={4} />

          {kodlarSoni > 0 && har > 0 && (
            <View style={s.xulosa}>
              <Ionicons name="shuffle" size={18} color={colors.brand} />
              <Text style={s.xulosaText}>
                {kodlarSoni} ta kod keyingi <Text style={{ fontWeight: "900" }}>{kodlarSoni * har} ta xarid</Text> ichida
                aralash chiqadi: har {har} ta xariddan biriga — qaysi biriga, hech kim bilmaydi.
              </Text>
            </View>
          )}
          {Qoidalar}
          <PrimaryButton label="🎁 Kodlarni yaratish" onPress={yarat} busy={busy} />
        </Card>
      </Screen>
    );
  }

  const ulush = faol.jami_xarid ? Math.min(1, faol.hisoblagich / faol.jami_xarid) : 0;
  const kutilgan = faol.kodlar.filter((k) => k.holat === "kutilmoqda");

  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      {faol.ogohlantirishlar.length > 0 && (
        <View style={s.xavf}>
          <Text style={s.xavfSarlavha}>⚠️ Qimor xavfi — ogohlantirish</Text>
          <Text style={s.xavfText}>Aksiya davomida narx oshirildi yoki chegirma olib tashlandi. ARZON ma'muriyatiga xabar yuborildi.</Text>
          {faol.ogohlantirishlar.slice(-5).map((o, i) => <Text key={i} style={s.xavfQator}>• {sana(o.vaqt)} — {o.matn}</Text>)}
        </View>
      )}

      <Card>
        <View style={s.qator}>
          <Text style={s.h}>🎁 Faol aksiya</Text>
          <Text style={s.kichik}>{sana(faol.yaratilgan_vaqt)} dan</Text>
        </View>
        <Text style={s.kichik}>{faol.kodlar_soni} ta kod · har {faol.oraliq} ta xariddan biriga</Text>
        <View style={s.progress}><View style={[s.progressIchi, { width: `${Math.round(ulush * 100)}%` }]} /></View>
        <Text style={s.kichik}>{faol.hisoblagich} / {faol.jami_xarid} xarid sanaldi</Text>
        <View style={s.sonlar}>
          <Son n={faol.soni.kutilmoqda} t="kutilmoqda" rang={colors.info} />
          <Son n={faol.soni.chiqdi} t="mijozga chiqdi" rang={colors.warn} />
          <Son n={faol.soni.berildi} t="berildi" rang={colors.store} />
        </View>
      </Card>

      <Card>
        <Text style={s.h}>🔎 Mijoz kodini tekshirish</Text>
        <Btn label="📷 QR ni skaner qilish" tone="store" onPress={() => setSkaner(true)} style={{ marginBottom: 10 }} />
        <Input value={tekshirKod} onChangeText={(t) => setTekshirKod(t.toUpperCase())} autoCapitalize="characters"
          placeholder="Masalan: K7P2XQ" maxLength={6} />
        <PrimaryButton label="Tekshirish" onPress={() => tekshir()} tone="store" />
        <QrSkaner visible={skaner} onClose={() => setSkaner(false)} onKod={(m) => tekshir(m)} sarlavha="Sovg'a QR kodini ramkaga tuting" />
      </Card>

      <Card>
        <View style={s.qator}>
          <Text style={s.h}>Kodlar</Text>
          <View style={{ flexDirection: "row", gap: 14 }}>
            <TouchableOpacity onPress={() => nusxa(matn(faol.kodlar), `${faol.kodlar.length} ta kod nusxalandi`)}>
              <Text style={s.link}>Hammasini nusxalash</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => Share.share({ message: matn(faol.kodlar) })}>
              <Ionicons name="share-outline" size={20} color={colors.brand} />
            </TouchableOpacity>
          </View>
        </View>
        <Text style={s.kichik}>Kod ustiga bosing — nusxalanadi. «Eslatma» faqat sizga ko'rinadi (qaysi sovg'aga yopishtirganingiz).</Text>
        <View style={s.grid}>
          {faol.kodlar.map((k) => (
            <View key={k.id} style={[s.chipta, k.holat !== "kutilmoqda" && s.chiptaChiqdi]}>
              <TouchableOpacity onPress={() => nusxa(k.kod)} activeOpacity={0.7}>
                <Text style={s.chiptaKod}>{k.kod}</Text>
              </TouchableOpacity>
              <Badge text={HOLAT[k.holat][0]} tone={HOLAT[k.holat][1]} />
              {k.holat !== "kutilmoqda" && k.order_id ? (
                <Text style={s.chiptaIzoh} numberOfLines={1}>#{k.order_id}{k.mijoz_ism ? ` · ${k.mijoz_ism}` : ""}</Text>
              ) : null}
              <TouchableOpacity onPress={() => { setEslatmaKod(k); setEslatma(k.eslatma || ""); }} style={s.eslatmaBtn}>
                <Ionicons name="create-outline" size={13} color={colors.textMuted} />
                <Text style={s.eslatmaText} numberOfLines={1}>{k.eslatma || "Eslatma"}</Text>
              </TouchableOpacity>
              {k.holat === "chiqdi" && (
                <TouchableOpacity onPress={() => berildi(k)} style={s.berBtn}><Text style={s.berText}>Sovg'ani berdim</Text></TouchableOpacity>
              )}
            </View>
          ))}
        </View>
      </Card>

      {Qoidalar}
      <TouchableOpacity onPress={() => yakunla(faol)} style={s.yakun}>
        <Text style={s.yakunText}>Aksiyani yakunlash{kutilgan.length ? ` (${kutilgan.length} ta kod hali chiqmagan)` : ""}</Text>
      </TouchableOpacity>
      {kutilgan.length === 0 && (
        <Text style={[s.kichik, { textAlign: "center", marginTop: 6 }]}>Hamma kodlar tarqatildi — yangi aksiya ochish uchun yakunlang.</Text>
      )}

      {/* Tekshiruv natijasi */}
      <Modal visible={!!topildi} transparent animationType="fade" onRequestClose={() => setTopildi(null)}>
        <View style={s.fon}>
          <View style={s.oyna}>
            <Text style={s.oynaKod}>{topildi?.kod}</Text>
            {topildi && <Badge text={HOLAT[topildi.holat][0]} tone={HOLAT[topildi.holat][1]} />}
            <Text style={s.oynaText}>
              Buyurtma #{topildi?.order_id}{topildi?.mijoz_ism ? ` · ${topildi.mijoz_ism}` : ""}
              {topildi?.eslatma ? `\nSovg'a: ${topildi.eslatma}` : ""}
              {topildi?.holat === "berildi" ? `\nBerilgan: ${sana(topildi.berilgan_vaqt)}` : ""}
            </Text>
            {topildi?.holat === "chiqdi" && <PrimaryButton label="✅ Sovg'ani berdim" onPress={() => berildi(topildi)} tone="store" />}
            <TouchableOpacity onPress={() => setTopildi(null)}><Text style={[s.link, { textAlign: "center", marginTop: 12 }]}>Yopish</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Eslatma */}
      <Modal visible={!!eslatmaKod} transparent animationType="fade" onRequestClose={() => setEslatmaKod(null)}>
        <View style={s.fon}>
          <View style={s.oyna}>
            <Text style={s.h}>{eslatmaKod?.kod} — eslatma</Text>
            <Text style={s.kichik}>Faqat sizga ko'rinadi. Masalan: «quloqchin», «2-javon».</Text>
            <TextInput style={s.eslatmaInput} value={eslatma} onChangeText={setEslatma} maxLength={255} autoFocus
              placeholder="Qaysi sovg'aga yopishtirdingiz?" placeholderTextColor={colors.textFaint} />
            <PrimaryButton label="Saqlash" onPress={eslatmaSaqla} />
            <TouchableOpacity onPress={() => setEslatmaKod(null)}><Text style={[s.link, { textAlign: "center", marginTop: 12 }]}>Bekor</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function Son({ n, t, rang }: { n?: number; t: string; rang: string }) {
  return (
    <View style={s.son}>
      <Text style={[s.sonN, { color: rang }]}>{n || 0}</Text>
      <Text style={s.sonT}>{t}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { alignItems: "center", paddingVertical: spacing.lg, paddingHorizontal: spacing.md },
  heroEmoji: { fontSize: 44 },
  heroSarlavha: { fontSize: font.h1, fontWeight: "900", color: colors.text, marginTop: 4 },
  heroText: { color: colors.textMuted, textAlign: "center", marginTop: 6, lineHeight: 20 },
  h: { fontSize: font.h3, fontWeight: "900", color: colors.text },
  kichik: { color: colors.textMuted, fontSize: font.small, marginTop: 4 },
  link: { color: colors.brand, fontWeight: "800" },
  qator: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  xulosa: { flexDirection: "row", gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.brandSoft, marginTop: spacing.md },
  xulosaText: { flex: 1, color: colors.text, lineHeight: 19 },
  qoida: { marginVertical: spacing.md, padding: 12, borderRadius: radius.md, backgroundColor: colors.bg, ...border.hair },
  qoidaSarlavha: { fontWeight: "900", color: colors.text, marginBottom: 4 },
  qoidaText: { color: colors.textMuted, fontSize: font.small, lineHeight: 18, marginTop: 2 },
  progress: { height: 8, borderRadius: 4, backgroundColor: colors.secondaryBg, marginTop: spacing.md, overflow: "hidden" },
  progressIchi: { height: 8, borderRadius: 4, backgroundColor: colors.brand },
  sonlar: { flexDirection: "row", marginTop: spacing.md, gap: 8 },
  son: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.bgSoft },
  sonN: { fontSize: font.h1, fontWeight: "900" },
  sonT: { color: colors.textMuted, fontSize: font.tiny, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: spacing.md },
  chipta: {
    width: "47%", flexGrow: 1, alignItems: "center", gap: 6, paddingVertical: 14, paddingHorizontal: 8,
    borderRadius: radius.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.brand, backgroundColor: colors.cardTop,
  },
  chiptaChiqdi: { borderColor: colors.line, backgroundColor: colors.bgSoft },
  chiptaKod: { fontSize: 26, fontWeight: "900", letterSpacing: 3, color: colors.text, fontVariant: ["tabular-nums"] },
  chiptaIzoh: { color: colors.textMuted, fontSize: font.tiny },
  eslatmaBtn: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" },
  eslatmaText: { color: colors.textMuted, fontSize: font.small, fontWeight: "600", flexShrink: 1 },
  berBtn: { backgroundColor: colors.store, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  berText: { color: "#fff", fontWeight: "800", fontSize: font.small },
  xavf: { marginBottom: spacing.md, padding: 14, borderRadius: radius.lg, backgroundColor: colors.saleSoft, borderWidth: 1, borderColor: colors.sale },
  xavfSarlavha: { color: colors.sale, fontWeight: "900", fontSize: font.h3 },
  xavfText: { color: colors.text, marginTop: 4, fontSize: font.small, lineHeight: 18 },
  xavfQator: { color: colors.sale, marginTop: 4, fontSize: font.small, fontWeight: "700" },
  yakun: { alignItems: "center", paddingVertical: 14, borderRadius: radius.lg, ...border.hair, backgroundColor: colors.bg },
  yakunText: { color: colors.sale, fontWeight: "800" },
  fon: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "center", padding: spacing.xl },
  oyna: { backgroundColor: colors.bg, borderRadius: radius.xl, padding: spacing.xl, gap: 10 },
  oynaKod: { fontSize: 34, fontWeight: "900", letterSpacing: 4, textAlign: "center", color: colors.text },
  oynaText: { color: colors.text, textAlign: "center", lineHeight: 20 },
  eslatmaInput: { ...border.hair, borderRadius: radius.md, paddingHorizontal: 12, height: 46, color: colors.text, marginVertical: 6 },
});
