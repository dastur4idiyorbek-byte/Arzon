/**
 * Profil.
 *   Yuqorida — avatar, ism, telefon (Telegram tasdiqlagan bo'lsa ✓), ARZON ID; tahrirlash.
 *   «Ulangan hisoblar» — Telegram (ulash tugmasi), email, Google. Telegram sotuvchi bo'lish uchun shart.
 *   Menyu — buyurtmalar, sotuvchi bo'lish, rol panellari, qoidalar; chiqish.
 * Backend: GET/PATCH /api/auth/me, POST /api/auth/telegram/link/start (+ /poll).
 */
import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Share, Alert, ScrollView, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api, xatoMatni } from "../api";
import { colors, radius, spacing, font, tracking, border, shadow } from "../theme";
import { useAuth } from "../auth/AuthContext";
import { useTelegramAuth } from "../auth/useTelegramAuth";
import { Input, PrimaryButton } from "../ui/Form";
import { bosHarflar } from "../ui/StoreLogo";

const TG = "#229ED9";
type Ikon = keyof typeof Ionicons.glyphMap;

function Qator({ icon, rang, label, izoh, onPress, oxiri }: {
  icon: Ikon; rang?: string; label: string; izoh?: string; onPress?: () => void; oxiri?: React.ReactNode;
}) {
  const r = rang || colors.text;
  const ichi = (
    <View style={s.qator}>
      <View style={[s.qatorIkon, { backgroundColor: r + "14" }]}><Ionicons name={icon} size={19} color={r} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.qatorText}>{label}</Text>
        {!!izoh && <Text style={s.qatorIzoh} numberOfLines={2}>{izoh}</Text>}
      </View>
      {oxiri ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textFaint} /> : null)}
    </View>
  );
  return onPress ? <TouchableOpacity onPress={onPress} activeOpacity={0.6}>{ichi}</TouchableOpacity> : ichi;
}

const Chiziq = () => <View style={s.chiziq} />;

/** "+998901234567" -> "+998 90 123 45 67" (boshqa formatlar o'zgarmaydi). */
function telKorinish(tel: string): string {
  const m = tel.replace(/\s+/g, "").match(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : tel;
}

function Holat({ ok, text }: { ok: boolean; text: string }) {
  return (
    <View style={[s.holat, { backgroundColor: ok ? colors.storeSoft : colors.secondaryBg }]}>
      {ok && <Ionicons name="checkmark-circle" size={12} color={colors.store} />}
      <Text style={[s.holatText, { color: ok ? colors.store : colors.textMuted }]}>{text}</Text>
    </View>
  );
}

export default function ProfileScreen({ navigation }: any) {
  const { user, roles, signOut, refresh } = useAuth();
  const [ism, setIsm] = useState("");
  const [tel, setTel] = useState("");
  const [tahrir, setTahrir] = useState(false);
  const [busy, setBusy] = useState(false);
  const tg = useTelegramAuth("ulash", () => Alert.alert("✅ Telegram ulandi", "Endi raqamingiz tasdiqlangan va sotuvchi bo'lishingiz mumkin."));

  useEffect(() => {
    setIsm(user?.ism || "");
    setTel(user?.tel || "");
  }, [user?.ism, user?.tel]);

  const tepa = (
    <View style={s.top}>
      <View>
        <Text style={s.logo}>ARZON</Text>
        <Text style={s.shior}>Profil</Text>
      </View>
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
            <Text style={s.mehmonIzoh}>Buyurtma berish, sotuvchi bo'lish va profilni boshqarish uchun hisobingizga kiring.</Text>
            <View style={{ height: 16, alignSelf: "stretch" }} />
            <View style={{ alignSelf: "stretch" }}>
              <PrimaryButton label="Kirish / Ro'yxatdan o'tish" onPress={() => navigation.navigate("Login")} />
            </View>
          </View>
          <View style={s.karta}>
            <Qator icon="document-text-outline" rang={colors.textMuted} label="Foydalanish qoidalari" onPress={() => navigation.navigate("Rules")} />
          </View>
        </ScrollView>
      </View>
    );
  }

  async function saqla() {
    setBusy(true);
    const { ok, status, data } = await api("/api/auth/me", { method: "PATCH", body: { ism: ism.trim(), tel: tel.trim() } });
    setBusy(false);
    if (ok) { await refresh(); setTahrir(false); Alert.alert("✅ Saqlandi", "Profil yangilandi."); }
    else Alert.alert("Saqlanmadi", xatoMatni(status, data));
  }

  function chiqish() {
    Alert.alert("Chiqish", "Hisobingizdan chiqmoqchimisiz?", [
      { text: "Yo'q", style: "cancel" },
      { text: "Chiqish", style: "destructive", onPress: signOut },
    ]);
  }

  const arzonId = `#${user.id}`;
  const o = (n: string) => () => navigation.navigate(n);
  const telegramUlangan = !!user.telegram_id;
  const telOzgardi = tel.trim() !== (user.tel || "");

  return (
    <View style={s.container}>
      {tepa}
      <ScrollView contentContainerStyle={s.ichi} keyboardShouldPersistTaps="handled">
        {/* Asosiy kartochka */}
        <View style={s.karta}>
          <View style={s.boshQator}>
            <View style={s.avatar}><Text style={s.avatarText}>{bosHarflar(user.ism || user.email || "A")}</Text></View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.ism} numberOfLines={2}>{user.ism || user.email || "Foydalanuvchi"}</Text>
              {user.tel
                ? <View style={s.telQator}>
                    <Text style={s.tel}>{telKorinish(user.tel)}</Text>
                    <Holat ok={!!user.tel_tasdiqlangan} text={user.tel_tasdiqlangan ? "Tasdiqlangan" : "Tasdiqlanmagan"} />
                  </View>
                : <Text style={s.telYoq}>Telefon raqami kiritilmagan</Text>}
            </View>
            <TouchableOpacity style={s.tahrirBtn} onPress={() => setTahrir((v) => !v)} hitSlop={6}>
              <Ionicons name={tahrir ? "close" : "create-outline"} size={19} color={colors.text} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={s.idBox} activeOpacity={0.7}
            onPress={() => Share.share({ message: `Mening ARZON ID raqamim: ${arzonId}` })}>
            <Text style={s.idLabel}>ARZON ID</Text>
            <Text style={s.idValue}>{arzonId}</Text>
            <Ionicons name="share-social-outline" size={18} color={colors.brand} />
          </TouchableOpacity>

          {tahrir && (
            <View style={s.tahrir}>
              <Input label="Ism" value={ism} onChangeText={setIsm} placeholder="Ismingiz" />
              <Input label="Telefon" value={tel} onChangeText={setTel} placeholder="+998 90 123 45 67" keyboardType="phone-pad" />
              {user.tel_tasdiqlangan && telOzgardi && (
                <Text style={s.ogohlantirish}>Raqamni qo'lda o'zgartirsangiz, u tasdiqlanmagan bo'lib qoladi.</Text>
              )}
              <PrimaryButton label="Saqlash" onPress={saqla} busy={busy} />
            </View>
          )}
        </View>

        {/* Ulangan hisoblar */}
        <Text style={s.bolim}>Ulangan hisoblar</Text>
        <View style={s.karta}>
          <Qator icon="paper-plane" rang={TG} label="Telegram"
            izoh={telegramUlangan
              ? (user.telegram_username ? `@${user.telegram_username}` : "Ulangan")
              : tg.kutilmoqda ? "Telegram'da «📱 Raqamni ulashish» tugmasini bosing" : "Sotuvchi bo'lish uchun shart · raqamni tasdiqlaydi"}
            oxiri={telegramUlangan ? <Holat ok text="Ulangan" />
              : tg.kutilmoqda
                ? <View style={s.kutish}>
                    <ActivityIndicator size="small" color={TG} />
                    <TouchableOpacity onPress={tg.bekor} hitSlop={8}><Text style={s.bekor}>Bekor</Text></TouchableOpacity>
                  </View>
                : <TouchableOpacity style={s.ulashBtn} onPress={tg.boshla} disabled={tg.boshlanmoqda}>
                    {tg.boshlanmoqda ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.ulashText}>Ulash</Text>}
                  </TouchableOpacity>} />
          <Chiziq />
          <Qator icon="mail-outline" rang={colors.info} label="Email" izoh={user.email || "Ulanmagan"}
            oxiri={user.email ? <Holat ok text="Ulangan" /> : null} />
          <Chiziq />
          <Qator icon="logo-google" rang={colors.sale} label="Google" izoh={user.google_ulangan ? "Ulangan" : "Ulanmagan"}
            oxiri={user.google_ulangan ? <Holat ok text="Ulangan" /> : null} />
        </View>

        {/* Menyu */}
        <Text style={s.bolim}>Mening ARZON'im</Text>
        <View style={s.karta}>
          <Qator icon="cube-outline" rang={colors.brand} label="Buyurtmalarim" onPress={o("Buyurtmalar")} />
          <Chiziq />
          <Qator icon="storefront-outline" rang={colors.store} label="Sotuvchi bo'lish"
            izoh={telegramUlangan ? "Lite yoki Pro obuna bilan do'kon oching" : "Avval Telegramni ulang"} onPress={o("BecomeSeller")} />
          {roles.includes("admin") && (<><Chiziq /><Qator icon="construct-outline" rang={colors.store} label="Do'kon paneli" onPress={o("AdminHome")} /></>)}
          {roles.includes("kuryer") && (<><Chiziq /><Qator icon="bicycle-outline" rang={colors.info} label="Kuryer paneli" onPress={o("KuryerHome")} /></>)}
          {roles.includes("super_admin") && (<><Chiziq /><Qator icon="shield-checkmark-outline" rang={colors.sale} label="Super-admin paneli" onPress={o("SuperAdminHome")} /></>)}
          <Chiziq />
          <Qator icon="document-text-outline" rang={colors.textMuted} label="Foydalanish qoidalari" onPress={o("Rules")} />
        </View>

        <TouchableOpacity onPress={chiqish} style={s.chiqish} activeOpacity={0.7}>
          <Ionicons name="log-out-outline" size={18} color={colors.sale} />
          <Text style={s.chiqishText}>Chiqish</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  top: {
    paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md, backgroundColor: colors.bg,
    borderBottomWidth: 1, borderBottomColor: colors.lineSoft,
  },
  logo: { fontSize: font.h1, fontWeight: "900", color: colors.brand, letterSpacing: tracking.wide },
  shior: { fontSize: font.tiny, fontWeight: "700", color: colors.textFaint, letterSpacing: 1.2, textTransform: "uppercase", marginTop: -2 },
  ichi: { padding: spacing.lg, paddingBottom: 48 },

  karta: { backgroundColor: colors.bg, borderRadius: 22, padding: spacing.lg, marginBottom: spacing.md, ...border.hair, ...shadow.sm },
  boshQator: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.brand, fontWeight: "900", fontSize: 22 },
  avatarBosh: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
  ism: { fontSize: font.h2 + 2, fontWeight: "900", color: colors.text, letterSpacing: tracking.h2 },
  mehmonIzoh: { color: colors.textMuted, fontSize: font.small, textAlign: "center", marginTop: 6, lineHeight: 18 },
  telQator: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  tel: { fontSize: font.body, color: colors.text, fontWeight: "700" },
  telYoq: { fontSize: font.small, color: colors.textFaint },
  tahrirBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  idBox: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: spacing.lg, backgroundColor: colors.brandSoft, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 },
  idLabel: { color: colors.textMuted, fontWeight: "800", fontSize: font.tiny, letterSpacing: 0.8 },
  idValue: { flex: 1, color: colors.brandDark, fontWeight: "900", fontSize: font.h3 },
  tahrir: { marginTop: spacing.lg, paddingTop: spacing.lg, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  ogohlantirish: { color: colors.warn, fontSize: font.small, fontWeight: "600", marginTop: -4, marginBottom: spacing.md },

  holat: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, height: 22, borderRadius: radius.pill },
  holatText: { fontSize: 10.5, fontWeight: "800" },

  bolim: { fontSize: font.small, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.6, textTransform: "uppercase", marginTop: spacing.sm, marginBottom: spacing.sm, marginLeft: 4 },
  qator: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
  qatorIkon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  qatorText: { color: colors.text, fontWeight: "800", fontSize: font.body },
  qatorIzoh: { color: colors.textMuted, fontSize: font.small, marginTop: 1 },
  chiziq: { height: 1, backgroundColor: colors.lineSoft, marginVertical: 8, marginLeft: 50 },
  ulashBtn: { backgroundColor: TG, borderRadius: radius.pill, paddingHorizontal: 16, height: 32, minWidth: 70, alignItems: "center", justifyContent: "center" },
  ulashText: { color: "#fff", fontWeight: "900", fontSize: font.small },
  kutish: { flexDirection: "row", alignItems: "center", gap: 10 },
  bekor: { color: colors.textMuted, fontWeight: "800", fontSize: font.small },

  chiqish: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, padding: 16, marginTop: spacing.sm, backgroundColor: colors.bg, borderRadius: 22, ...border.hair },
  chiqishText: { color: colors.sale, fontWeight: "900" },
});
