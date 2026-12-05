/**
 * Profil (ro'yxatdan o'tgandan keyin).
 *   Tepada o'ngda ☰ — Sozlamalar (profilni tahrirlash, ulangan hisoblar, til, tungi rejim,
 *   foydalanish shartlari, ilova haqida, chiqish). Sahifa qisqa bo'lishi uchun hammasi o'sha yerda.
 *   Asosiy kartochka: chapda profil rasmi (bosilsa almashtiriladi), o'ngda ism-familiya va
 *   ARZON ID (nusxa olish). Sotuvchi bo'lsa — obuna (Lite/Pro) va KUNLIK teskari sanoq.
 *   Uning ostida — ingichka «Buyurtmalarim» kartochkasi (faol buyurtmalar va oxirgi holat).
 *   Sotuvchi bo'lish: ariza tasdiqlangach «Sotuvchi bo'lish» o'rnida «Magazin boshqaruvi»
 *   («Oshxona boshqaruvi») paydo bo'ladi va bir marta «Xush kelibsiz, sotuvchi!» oynasi chiqadi.
 * Backend: GET/PATCH /api/auth/me, GET /api/orders, GET /api/super-admin/seller-requests/mine.
 */
import React, { useCallback, useEffect, useState } from "react";
import { View, StyleSheet, TouchableOpacity, Alert, ScrollView, Image, ActivityIndicator, Modal } from "react-native";
import { Text } from "../ui/Matn";
import * as SecureStore from "expo-secure-store";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "../ui/Ikonka";
import * as Clipboard from "expo-clipboard";
import { api, xatoMatni } from "../api";
import { colors, radius, spacing, font, tracking, border, shadow } from "../theme";
import { useAuth, Obuna } from "../auth/AuthContext";
import { PrimaryButton } from "../ui/Form";
import { bosHarflar } from "../ui/StoreLogo";
import { Toast } from "../ui/ProductGrid";
import { toliqUrl } from "../types";
import { pickImage, uploadImage } from "../upload";
import { HOLAT, TUGAGAN } from "./OrdersScreen";
import { useYetkazish } from "../sozlamalar";

type Ikon = keyof typeof Ionicons.glyphMap;
type OrderLite = { id: number; holat: string };
type ArizaLite = { id: number; holat: string; sorov_turi: string; dokon_nomi: string };
/** Har bir do'kon uchun «Xush kelibsiz» faqat bir marta ko'rsatiladi. */
const xushKalit = (storeId: number) => `arzon_xush_kelibsiz_${storeId}`;
const KUN_MS = 24 * 60 * 60 * 1000;

/** Necha kun qoldi (soat ko'rsatilmaydi): bugun tugasa ham 1 kun deb hisoblanadi; o'tgan bo'lsa 0. */
export function qolganKun(tugash: string | null, hozir = Date.now()): number | null {
  if (!tugash) return null;
  const ms = new Date(tugash).getTime() - hozir;
  return ms <= 0 ? 0 : Math.ceil(ms / KUN_MS);
}

const TARIF: Record<string, { nom: string; fon: string; rang: string }> = {
  pro: { nom: "PRO", fon: colors.brand, rang: "#fff" },
  lite: { nom: "LITE", fon: colors.secondaryBg, rang: colors.text },
  kafe: { nom: "KAFE", fon: colors.storeSoft, rang: colors.store },
};

function ObunaQator({ o, hozir }: { o: Obuna; hozir: number }) {
  const kun = qolganKun(o.tugash, hozir);
  const t = TARIF[o.tarif_turi] || TARIF.lite;
  const tugagan = kun === 0;
  const oz = kun != null && kun > 0 && kun <= 3;
  return (
    <View style={s.obuna}>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={[s.tarif, { backgroundColor: t.fon }]}><Text style={[s.tarifText, { color: t.rang }]}>{t.nom} obuna</Text></View>
        <Text style={s.obunaDokon} numberOfLines={1}>{o.dokon_nomi}</Text>
      </View>
      {kun == null ? (
        <Text style={s.muddatsiz}>Muddatsiz</Text>
      ) : tugagan ? (
        <View style={s.kunQuti}><Text style={[s.kunIzoh, { color: colors.sale }]}>Muddati{"\n"}tugagan</Text></View>
      ) : (
        <View style={s.kunQuti}>
          <Text style={[s.kun, oz && { color: colors.sale }]}>{kun}</Text>
          <Text style={[s.kunIzoh, oz && { color: colors.sale }]}>kun{"\n"}qoldi</Text>
        </View>
      )}
    </View>
  );
}

function IngichkaKarta({ icon, rang, label, izoh, onPress }: { icon: Ikon; rang: string; label: string; izoh?: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={s.ingichka} onPress={onPress} activeOpacity={0.7}>
      <View style={[s.ingIkon, { backgroundColor: rang + "14" }]}><Ionicons name={icon} size={18} color={rang} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.ingText}>{label}</Text>
        {!!izoh && <Text style={s.ingIzoh} numberOfLines={1}>{izoh}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </TouchableOpacity>
  );
}

/** Ariza tasdiqlangandan keyin bir marta: foydalanuvchi endi sotuvchi ekanini bildiradi. */
function XushKelibsiz({ obuna, onOch, onYop }: { obuna: Obuna | null; onOch: () => void; onYop: () => void }) {
  const kafe = obuna?.turi === "kafe";
  const qadamlar: [Ikon, string][] = [
    ["storefront-outline", kafe ? "Oshxona profilini to'ldiring" : "Do'kon profilini to'ldiring"],
    ["pricetags-outline", kafe ? "Birinchi taomlaringizni qo'shing" : "Birinchi tovarlaringizni qo'shing"],
    ["card-outline", "To'lov usullaringizni kiriting"],
  ];
  return (
    <Modal visible={!!obuna} transparent animationType="fade" onRequestClose={onYop}>
      <View style={s.modalFon}>
        <View style={s.modal}>
          <View style={s.modalBelgi}><Text style={{ fontSize: 38 }}>🎉</Text></View>
          <Text style={s.modalSarlavha}>Xush kelibsiz, sotuvchi!</Text>
          <Text style={s.modalMatn}>
            «{obuna?.dokon_nomi}» tasdiqlandi. Endi profilingizda «Sotuvchi bo'lish» o'rnida
            {" "}«{kafe ? "Oshxona" : "Magazin"} boshqaruvi» bo'limi bor.
          </Text>
          <View style={s.modalQadamlar}>
            {qadamlar.map(([ic, t], i) => (
              <View key={t} style={s.modalQadam}>
                <View style={s.modalRaqam}><Text style={s.modalRaqamText}>{i + 1}</Text></View>
                <Ionicons name={ic} size={16} color={colors.store} />
                <Text style={s.modalQadamText}>{t}</Text>
              </View>
            ))}
          </View>
          <PrimaryButton label={`${kafe ? "Oshxona" : "Magazin"} boshqaruviga o'tish`} tone="store" onPress={onOch} />
          <TouchableOpacity onPress={onYop} style={s.modalKeyin} hitSlop={6}>
            <Text style={s.modalKeyinText}>Keyinroq</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

export default function ProfileScreen({ navigation }: any) {
  const { user, roles, refresh } = useAuth();
  const yetkazish = useYetkazish();
  const [orders, setOrders] = useState<OrderLite[] | null>(null);
  const [rasmBusy, setRasmBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [hozir, setHozir] = useState(Date.now());
  const [ariza, setAriza] = useState<ArizaLite | null>(null);
  const [xush, setXush] = useState<Obuna | null>(null);
  const obunaSoni = user?.obunalar?.length || 0;

  // Ekranga qaytilganda: buyurtmalar va kunlik sanoq yangilanadi.
  useFocusEffect(useCallback(() => {
    if (!user) return;
    setHozir(Date.now());
    api<OrderLite[]>("/api/orders").then((r) => setOrders(r.ok && Array.isArray(r.data) ? r.data : []));
    api<ArizaLite[]>("/api/super-admin/seller-requests/mine").then((r) => {
      const oxirgi = r.ok && Array.isArray(r.data) ? r.data[0] || null : null;
      setAriza(oxirgi);
      // Ariza endigina tasdiqlangan, lekin profil hali eski — bir marta yangilaymiz.
      if (oxirgi?.holat === "tasdiqlandi" && obunaSoni === 0) refresh();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, obunaSoni]));

  // Yangi tasdiqlangan do'kon uchun «Xush kelibsiz» (har do'konga bir marta).
  useEffect(() => {
    const list = user?.obunalar || [];
    let bekor = false;
    (async () => {
      for (const ob of list) {
        let korilgan: string | null = "1";
        try { korilgan = await SecureStore.getItemAsync(xushKalit(ob.store_id)); } catch { /* saqlab bo'lmasa ko'rsatmaymiz */ }
        if (!korilgan) { if (!bekor) setXush(ob); return; }
      }
    })();
    return () => { bekor = true; };
  }, [user?.obunalar]);

  async function xushYop(och: boolean) {
    const ob = xush;
    setXush(null);
    if (ob) { try { await SecureStore.setItemAsync(xushKalit(ob.store_id), "1"); } catch { /* ignore */ } }
    if (och) navigation.navigate("AdminHome");
  }
  // Ekran ochiq tursa ham kun almashganda sanoq kamaysin.
  useEffect(() => {
    const t = setInterval(() => setHozir(Date.now()), 60 * 60 * 1000);
    return () => clearInterval(t);
  }, []);

  const tepa = (
    <View style={s.top}>
      <View>
        <Text style={s.logo}>ARZON</Text>
        <Text style={s.shior}>Profil</Text>
      </View>
      {!!user && (
        <TouchableOpacity style={s.menuBtn} onPress={() => navigation.navigate("Settings")} hitSlop={6}>
          <Ionicons name="menu" size={24} color={colors.text} />
        </TouchableOpacity>
      )}
    </View>
  );

  if (!user) {
    return (
      <View style={s.container}>
        {tepa}
        <ScrollView contentContainerStyle={s.ichi}>
          <View style={[s.karta, { alignItems: "center", paddingVertical: 32 }]}>
            <View style={s.avatarBosh}><Ionicons name="person" size={34} color={colors.textFaint} /></View>
            <Text style={[s.ism, { marginTop: spacing.md }]}>Profilga kiring</Text>
            <Text style={s.mehmonIzoh}>Buyurtma berish va uning holatini kuzatish uchun hisobingizga kiring.</Text>
            <View style={{ height: 16 }} />
            <View style={{ alignSelf: "stretch" }}>
              <PrimaryButton label="Kirish / Ro'yxatdan o'tish" onPress={() => navigation.navigate("Login")} />
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  async function rasmAlmashtir() {
    const a = await pickImage(false, true);
    if (!a) return;
    setRasmBusy(true);
    const url = await uploadImage(a);
    if (!url) { setRasmBusy(false); return Alert.alert("Yuklanmadi", "Rasmni yuklab bo'lmadi. Qayta urinib ko'ring."); }
    const r = await api("/api/auth/me", { method: "PATCH", body: { rasm_url: url } });
    if (r.ok) await refresh(); else Alert.alert("Saqlanmadi", xatoMatni(r.status, r.data));
    setRasmBusy(false);
  }

  async function idNusxa() {
    await Clipboard.setStringAsync(String(user!.id));
    setToast("ID nusxalandi");
    setTimeout(() => setToast(null), 1500);
  }

  const rasm = toliqUrl(user.rasm_url);
  const obunalar = user.obunalar || [];
  const faol = (orders || []).filter((o) => !TUGAGAN.includes(o.holat));
  const oxirgi = orders && orders[0];
  const buyurtmaIzoh = orders == null ? "Yuklanmoqda…"
    : faol.length > 0 ? `${faol.length} ta faol · ${(HOLAT[faol[0].holat]?.t || faol[0].holat)}`
    : oxirgi ? `Oxirgisi: ${HOLAT[oxirgi.holat]?.t || oxirgi.holat}`
    : "Hali buyurtma yo'q";
  const o = (n: string) => () => navigation.navigate(n);

  // Sotuvchi bo'lgan foydalanuvchi uchun «Sotuvchi bo'lish» o'rniga «Magazin boshqaruvi».
  const sotuvchi = obunalar.length > 0 || roles.includes("admin");
  const asosiy = obunalar[0];
  const kafe = !!asosiy && obunalar.every((x) => x.turi === "kafe");
  const boshqaruvNomi = kafe ? "Oshxona boshqaruvi" : "Magazin boshqaruvi";
  const asosiyKun = asosiy ? qolganKun(asosiy.tugash, hozir) : null;
  const boshqaruvIzoh = !asosiy ? "Do'kon, tovarlar, buyurtmalar"
    : obunalar.length > 1 ? `${obunalar.length} ta do'kon · tovarlar, buyurtmalar`
    : asosiyKun === 0 || asosiy.holat !== "faol" ? `${asosiy.dokon_nomi} · obunani yangilang`
    : `${asosiy.dokon_nomi} · tovarlar, buyurtmalar`;
  const sotuvchiIzoh = ariza?.holat === "kutilmoqda" ? "⏳ Arizangiz ko'rib chiqilmoqda"
    : ariza?.holat === "rad_etildi" ? "❌ Oxirgi ariza rad etildi — qayta yuboring"
    : user.telegram_id ? "Magazin yoki oshxona oching (Lite / Pro)" : "Avval Telegramni ulang";

  return (
    <View style={s.container}>
      {tepa}
      <ScrollView contentContainerStyle={s.ichi}>
        {/* Asosiy kartochka */}
        <View style={s.karta}>
          <View style={s.boshQator}>
            <TouchableOpacity onPress={rasmAlmashtir} activeOpacity={0.8} disabled={rasmBusy}>
              <View style={s.avatar}>
                {rasm ? <Image source={{ uri: rasm }} style={s.avatarRasm} />
                  : <Text style={s.avatarText}>{bosHarflar(user.ism || user.email || "A")}</Text>}
                {rasmBusy && <View style={s.avatarBand}><ActivityIndicator color="#fff" /></View>}
              </View>
              <View style={s.kamera}><Ionicons name="camera" size={12} color="#fff" /></View>
            </TouchableOpacity>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={s.ism} numberOfLines={2}>{user.ism || user.email || "Foydalanuvchi"}</Text>
              <TouchableOpacity style={s.id} onPress={idNusxa} activeOpacity={0.6} hitSlop={6}>
                <Text style={s.idText}>ID {user.id}</Text>
                <Ionicons name="copy-outline" size={13} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>
          {obunalar.length > 0 && (
            <View style={s.obunalar}>
              {obunalar.map((ob) => <ObunaQator key={ob.store_id} o={ob} hozir={hozir} />)}
            </View>
          )}
        </View>

        {/* Buyurtmalar — ingichka kartochka */}
        <IngichkaKarta icon="receipt-outline" rang={colors.brand} label="Buyurtmalarim" izoh={buyurtmaIzoh} onPress={o("Buyurtmalar")} />

        {/* Sotuvchi: ariza tasdiqlangach shu joy «Magazin boshqaruvi»ga aylanadi */}
        {sotuvchi ? (
          <IngichkaKarta icon={kafe ? "restaurant-outline" : "storefront"} rang={colors.store} label={boshqaruvNomi}
            izoh={boshqaruvIzoh} onPress={o("AdminHome")} />
        ) : (
          <IngichkaKarta icon="storefront-outline" rang={colors.store} label="Sotuvchi bo'lish" izoh={sotuvchiIzoh} onPress={o("BecomeSeller")} />
        )}

        {/* Rol panellari */}
        {roles.includes("kuryer") && yetkazish && <IngichkaKarta icon="bicycle-outline" rang={colors.info} label="Kuryer paneli" onPress={o("KuryerHome")} />}
        {roles.includes("super_admin") && <IngichkaKarta icon="shield-checkmark-outline" rang={colors.sale} label="Super-admin paneli" onPress={o("SuperAdminHome")} />}

      </ScrollView>
      <Toast text={toast} />
      <XushKelibsiz obuna={xush} onOch={() => xushYop(true)} onYop={() => xushYop(false)} />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  top: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md, backgroundColor: colors.bg,
    borderBottomWidth: 1, borderBottomColor: colors.lineSoft,
  },
  logo: { fontSize: font.h1, fontWeight: "900", color: colors.brand, letterSpacing: tracking.wide },
  shior: { fontSize: font.tiny, fontWeight: "700", color: colors.textFaint, letterSpacing: 1.2, textTransform: "uppercase", marginTop: -2 },
  menuBtn: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.secondaryBg },
  ichi: { padding: spacing.lg, paddingBottom: 48, gap: spacing.md },

  karta: { backgroundColor: colors.bg, borderRadius: 24, padding: spacing.lg, ...border.hair, ...shadow.sm },
  boshQator: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  avatarRasm: { width: 76, height: 76 },
  avatarText: { color: colors.brand, fontWeight: "900", fontSize: 26 },
  avatarBand: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" },
  kamera: { position: "absolute", right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.bg },
  avatarBosh: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
  ism: { fontSize: font.h1 - 2, fontWeight: "900", color: colors.text, letterSpacing: tracking.h1 },
  mehmonIzoh: { color: colors.textMuted, fontSize: font.small, textAlign: "center", marginTop: 6, lineHeight: 18 },
  id: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", backgroundColor: colors.secondaryBg, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill },
  idText: { fontSize: font.small, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.3 },

  obunalar: { marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.lineSoft, gap: spacing.md },
  obuna: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  tarif: { alignSelf: "flex-start", paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill },
  tarifText: { fontSize: 10.5, fontWeight: "900", letterSpacing: 0.6 },
  obunaDokon: { fontSize: font.body, fontWeight: "800", color: colors.text },
  kunQuti: { flexDirection: "row", alignItems: "center", gap: 6 },
  kun: { fontSize: 30, fontWeight: "900", color: colors.text, letterSpacing: tracking.hero },
  kunIzoh: { fontSize: font.tiny, fontWeight: "800", color: colors.textMuted, lineHeight: 13 },
  muddatsiz: { fontSize: font.small, fontWeight: "800", color: colors.textMuted },

  ingichka: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.bg, borderRadius: radius.xl, paddingHorizontal: spacing.md, paddingVertical: 10, ...border.hair },
  ingIkon: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  ingText: { color: colors.text, fontWeight: "800", fontSize: font.body },
  ingIzoh: { color: colors.textMuted, fontSize: font.small, marginTop: 1 },

  modalFon: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)", alignItems: "center", justifyContent: "center", padding: spacing.xl },
  modal: { alignSelf: "stretch", backgroundColor: colors.bg, borderRadius: 28, padding: spacing.xl, alignItems: "stretch", ...shadow.sm },
  modalBelgi: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.storeSoft, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  modalSarlavha: { fontSize: font.h1, fontWeight: "900", color: colors.text, textAlign: "center", marginTop: spacing.md, letterSpacing: tracking.h1 },
  modalMatn: { color: colors.textMuted, fontSize: font.small, textAlign: "center", lineHeight: 19, marginTop: 6 },
  modalQadamlar: { backgroundColor: colors.bgSoft, borderRadius: 18, padding: spacing.md, gap: 10, marginVertical: spacing.lg },
  modalQadam: { flexDirection: "row", alignItems: "center", gap: 8 },
  modalRaqam: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.store, alignItems: "center", justifyContent: "center" },
  modalRaqamText: { color: "#fff", fontSize: 11, fontWeight: "900" },
  modalQadamText: { flex: 1, color: colors.text, fontWeight: "700", fontSize: font.small },
  modalKeyin: { alignSelf: "center", paddingVertical: 12, marginTop: 4 },
  modalKeyinText: { color: colors.textMuted, fontWeight: "800" },
});
