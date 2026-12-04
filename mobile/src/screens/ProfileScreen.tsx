/**
 * Profil (ro'yxatdan o'tgandan keyin).
 *   Tepada o'ngda ☰ — Sozlamalar (profilni tahrirlash, ulangan hisoblar, til, tungi rejim,
 *   foydalanish shartlari, ilova haqida, chiqish). Sahifa qisqa bo'lishi uchun hammasi o'sha yerda.
 *   Asosiy kartochka: chapda profil rasmi (bosilsa almashtiriladi), o'ngda ism-familiya va
 *   ARZON ID (nusxa olish). Sotuvchi bo'lsa — obuna (Lite/Pro) va KUNLIK teskari sanoq.
 *   Uning ostida — ingichka «Buyurtmalarim» kartochkasi (faol buyurtmalar va oxirgi holat).
 * Backend: GET/PATCH /api/auth/me, GET /api/orders.
 */
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, Image, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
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

type Ikon = keyof typeof Ionicons.glyphMap;
type OrderLite = { id: number; holat: string };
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

export default function ProfileScreen({ navigation }: any) {
  const { user, roles, refresh } = useAuth();
  const [orders, setOrders] = useState<OrderLite[] | null>(null);
  const [rasmBusy, setRasmBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [hozir, setHozir] = useState(Date.now());

  // Ekranga qaytilganda: buyurtmalar va kunlik sanoq yangilanadi.
  useFocusEffect(useCallback(() => {
    if (!user) return;
    setHozir(Date.now());
    api<OrderLite[]>("/api/orders").then((r) => setOrders(r.ok && Array.isArray(r.data) ? r.data : []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]));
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
        <IngichkaKarta icon="cube-outline" rang={colors.brand} label="Buyurtmalarim" izoh={buyurtmaIzoh} onPress={o("Buyurtmalar")} />

        {/* Rol panellari */}
        {roles.includes("admin") && <IngichkaKarta icon="construct-outline" rang={colors.store} label="Do'kon paneli" onPress={o("AdminHome")} />}
        {roles.includes("kuryer") && <IngichkaKarta icon="bicycle-outline" rang={colors.info} label="Kuryer paneli" onPress={o("KuryerHome")} />}
        {roles.includes("super_admin") && <IngichkaKarta icon="shield-checkmark-outline" rang={colors.sale} label="Super-admin paneli" onPress={o("SuperAdminHome")} />}

        {/* Sotuvchi bo'lish — joyi keyin kelishiladi */}
        <IngichkaKarta icon="storefront-outline" rang={colors.store} label="Sotuvchi bo'lish"
          izoh={user.telegram_id ? "Lite yoki Pro obuna bilan do'kon oching" : "Avval Telegramni ulang"} onPress={o("BecomeSeller")} />
      </ScrollView>
      <Toast text={toast} />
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
});
