import React, { useState } from "react";
import { View, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Platform, Image, ActivityIndicator } from "react-native";
import { Text } from "../ui/Matn";
import { Ionicons } from "../ui/Ikonka";
import { api, xatoMatni } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { useAuth, AuthUser } from "../auth/AuthContext";
import { useTelegramAuth } from "../auth/useTelegramAuth";
import { Press } from "../ui/Press";

const TG = "#229ED9";

type AuthResp = { token: string; user: AuthUser; roles: string[] };
type Mode = "login" | "register" | "forgot" | "reset";

/** Parol maydoni + ko'zcha (eye / eye-off) tugmasi. */
function ParolInput({ value, onChangeText, placeholder = "Parol" }: { value: string; onChangeText: (t: string) => void; placeholder?: string }) {
  const [korinadi, setKorinadi] = useState(false);
  return (
    <View style={styles.parolWrap}>
      <TextInput
        style={styles.parolInput} placeholderTextColor={colors.textFaint} placeholder={placeholder}
        secureTextEntry={!korinadi} autoCapitalize="none" autoCorrect={false}
        value={value} onChangeText={onChangeText}
      />
      <TouchableOpacity onPress={() => setKorinadi((v) => !v)} hitSlop={10} style={styles.eye}>
        <Ionicons name={korinadi ? "eye-off" : "eye"} size={22} color={colors.textMuted} />
      </TouchableOpacity>
    </View>
  );
}

/**
 * Kirish ekrani (mehmon uchun modal).
 *   Asosiy yo'l — Telegram: bepul, SMS kerak emas, raqam Telegram orqali tasdiqlanadi.
 *   Zaxira — email/parol va Google («Boshqa usul bilan kirish» ostida).
 */
export default function LoginScreen({ navigation }: any) {
  const { signInWithToken } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [parol, setParol] = useState("");
  const [ism, setIsm] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [boshqa, setBoshqa] = useState(false);

  function yopish() {
    if (navigation?.canGoBack?.()) navigation.goBack();
  }
  const tg = useTelegramAuth("kirish", yopish);

  async function submitEmail() {
    if (!email.trim() || parol.length < 6) {
      Alert.alert("Diqqat", "Email va kamida 6 belgili parol kiriting.");
      return;
    }
    setBusy(true);
    const path = mode === "register" ? "/api/auth/register" : "/api/auth/login";
    const body = mode === "register"
      ? { email: email.trim(), parol, ism: ism.trim() || undefined }
      : { email: email.trim(), parol };
    const { ok, status, data } = await api<AuthResp>(path, { method: "POST", body });
    setBusy(false);
    if (ok && data) {
      await signInWithToken(data.token, data.user, data.roles);
      yopish();
    } else {
      Alert.alert("Kirib bo'lmadi", xatoMatni(status, data));
    }
  }

  async function forgot() {
    if (!email.trim()) return Alert.alert("Email kiriting", "Parolni tiklash uchun email kiriting.");
    setBusy(true);
    const { ok, status, data } = await api<{ ok: boolean; reset_token?: string }>("/api/auth/forgot", {
      method: "POST", body: { email: email.trim() },
    });
    setBusy(false);
    if (!ok) return Alert.alert("Xatolik", xatoMatni(status, data));
    if (data?.reset_token) setToken(data.reset_token); // faqat dev rejimida backend qaytaradi
    setMode("reset");
    Alert.alert("Kod yuborildi", "Agar email ro'yxatdan o'tgan bo'lsa, tiklash kodi yuboriladi. Kodni va yangi parolni kiriting.");
  }

  async function reset() {
    if (!token.trim() || parol.length < 6) {
      return Alert.alert("Diqqat", "Kod va kamida 6 belgili yangi parol kiriting.");
    }
    setBusy(true);
    const { ok, status, data } = await api("/api/auth/reset", {
      method: "POST", body: { token: token.trim(), yangi_parol: parol },
    });
    setBusy(false);
    if (ok) {
      setParol(""); setToken(""); setMode("login");
      Alert.alert("✅ Parol yangilandi", "Endi yangi parol bilan kiring.");
    } else {
      Alert.alert("Tiklanmadi", xatoMatni(status, data));
    }
  }

  function socialSoon(nomi: string) {
    Alert.alert(nomi, `${nomi} bilan kirish build sozlashida yoqiladi.`);
  }

  const tiklash = mode === "forgot" || mode === "reset";

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Image source={require("../../assets/icon.png")} style={styles.logoImg} />
      <Text style={styles.logo}>ARZON</Text>
      <Text style={styles.sub}>Arzon narx · Sifatli mahsulot · Tez yetkazish</Text>

      {tg.kutilmoqda ? (
        <View style={styles.kutish}>
          <View style={styles.tgDoira}><Ionicons name="paper-plane" size={30} color="#fff" /></View>
          <Text style={styles.kutishTitle}>Telegram'da tasdiqlang</Text>
          {[
            "ARZON botida «Start» tugmasini bosing",
            "«📱 Raqamni ulashish» tugmasini bosing",
            "Shu ilovaga qayting — avtomatik kirasiz",
          ].map((m, i) => (
            <View key={i} style={styles.qadam}>
              <View style={styles.qadamRaqam}><Text style={styles.qadamRaqamText}>{i + 1}</Text></View>
              <Text style={styles.qadamText}>{m}</Text>
            </View>
          ))}
          <View style={styles.kutishHolat}>
            <ActivityIndicator color={TG} />
            <Text style={styles.kutishHolatText}>Tasdiq kutilmoqda…</Text>
          </View>
          <TouchableOpacity style={styles.tgIkkinchi} onPress={tg.botniOch}>
            <Text style={styles.tgIkkinchiText}>Telegramni qayta ochish</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={tg.bekor}><Text style={styles.guest}>Bekor qilish</Text></TouchableOpacity>
        </View>
      ) : (
        <>
          {!tiklash && (
            <>
              <Press style={[styles.tgBtn, tg.boshlanmoqda && { opacity: 0.7 }]} onPress={tg.boshla} disabled={tg.boshlanmoqda}>
                {tg.boshlanmoqda ? <ActivityIndicator color="#fff" /> : <Ionicons name="paper-plane" size={20} color="#fff" />}
                <Text style={styles.tgBtnText}>Telegram orqali kirish</Text>
              </Press>
              <View style={styles.afzallik}>
                <Ionicons name="shield-checkmark" size={14} color={colors.store} />
                <Text style={styles.afzallikText}>Bepul · SMS kerak emas · Raqam tasdiqlanadi</Text>
              </View>
            </>
          )}

          {!boshqa && !tiklash ? (
            <TouchableOpacity style={styles.boshqaBtn} onPress={() => setBoshqa(true)}>
              <Text style={styles.boshqaText}>Boshqa usul bilan kirish</Text>
              <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          ) : (
            <>
              {!tiklash && <View style={styles.orRow}><View style={styles.line} /><Text style={styles.or}>yoki</Text><View style={styles.line} /></View>}
              {!tiklash && (
                <View style={styles.tabs}>
                  <TouchableOpacity onPress={() => setMode("login")} style={[styles.tab, mode === "login" && styles.tabOn]}>
                    <Text style={[styles.tabText, mode === "login" && styles.tabTextOn]}>Kirish</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setMode("register")} style={[styles.tab, mode === "register" && styles.tabOn]}>
                    <Text style={[styles.tabText, mode === "register" && styles.tabTextOn]}>Ro'yxatdan o'tish</Text>
                  </TouchableOpacity>
                </View>
              )}

              {tiklash && <Text style={styles.title}>Parolni tiklash</Text>}

              {mode === "register" && (
                <TextInput style={styles.input} placeholder="Ismingiz" placeholderTextColor={colors.textFaint} value={ism} onChangeText={setIsm} />
              )}
              <TextInput
                style={styles.input} placeholderTextColor={colors.textFaint} placeholder="Email" autoCapitalize="none"
                keyboardType="email-address" value={email} onChangeText={setEmail} editable={mode !== "reset"}
              />
              {mode === "reset" && (
                <TextInput style={styles.input} placeholderTextColor={colors.textFaint} placeholder="Tiklash kodi"
                  autoCapitalize="none" value={token} onChangeText={setToken} />
              )}
              {mode !== "forgot" && <ParolInput value={parol} onChangeText={setParol} placeholder={mode === "reset" ? "Yangi parol" : "Parol"} />}

              <TouchableOpacity style={[styles.primary, busy && { opacity: 0.6 }]} disabled={busy}
                onPress={mode === "forgot" ? forgot : mode === "reset" ? reset : submitEmail}>
                <Text style={styles.primaryText}>
                  {busy ? "..." : mode === "register" ? "Ro'yxatdan o'tish" : mode === "forgot" ? "Kod yuborish"
                    : mode === "reset" ? "Parolni yangilash" : "Kirish"}
                </Text>
              </TouchableOpacity>

              {mode === "login" && (
                <TouchableOpacity onPress={() => setMode("forgot")}>
                  <Text style={styles.link}>Parolni unutdingizmi?</Text>
                </TouchableOpacity>
              )}
              {tiklash && (
                <TouchableOpacity onPress={() => { setMode("login"); setParol(""); }}>
                  <Text style={styles.link}>← Kirishga qaytish</Text>
                </TouchableOpacity>
              )}
              {!tiklash && (
                <>
                  <TouchableOpacity style={[styles.social, { marginTop: spacing.lg }]} onPress={() => socialSoon("Google")}>
                    <Text style={styles.socialText}>Google bilan kirish</Text>
                  </TouchableOpacity>
                  {Platform.OS === "ios" && (
                    <TouchableOpacity style={[styles.social, { backgroundColor: "#000" }]} onPress={() => socialSoon("Apple")}>
                      <Text style={[styles.socialText, { color: "#fff" }]}>Apple bilan kirish</Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
            </>
          )}
          {!tiklash && <TouchableOpacity onPress={yopish}><Text style={styles.guest}>Mehmon sifatida davom etish</Text></TouchableOpacity>}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: colors.bgSoft, padding: spacing.xl, justifyContent: "center" },
  logoImg: { width: 88, height: 88, borderRadius: radius.xl, alignSelf: "center", marginBottom: spacing.md },
  logo: { fontSize: 32, fontWeight: "900", color: colors.brand, textAlign: "center", letterSpacing: 2 },
  sub: { textAlign: "center", color: colors.textMuted, marginBottom: spacing.xl, fontSize: font.small },
  title: { fontSize: font.h2, fontWeight: "800", color: colors.text, textAlign: "center", marginBottom: spacing.lg },
  tabs: { flexDirection: "row", backgroundColor: colors.secondaryBg, borderRadius: radius.md, padding: 4, marginBottom: spacing.lg },
  tab: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: radius.sm },
  tabOn: { backgroundColor: colors.bg },
  tabText: { color: colors.textMuted, fontWeight: "700" },
  tabTextOn: { color: colors.brand },
  input: {
    backgroundColor: colors.bg, borderRadius: radius.md, paddingHorizontal: 16, height: 52,
    fontSize: font.body, marginBottom: spacing.md, color: colors.text, ...border.hair,
  },
  parolWrap: {
    flexDirection: "row", alignItems: "center", backgroundColor: colors.bg, borderRadius: radius.md,
    marginBottom: spacing.md, ...border.hair,
  },
  parolInput: { flex: 1, height: 52, paddingHorizontal: 16, fontSize: font.body, color: colors.text },
  eye: { paddingHorizontal: 14, height: 52, justifyContent: "center" },
  primary: { backgroundColor: colors.brand, borderRadius: radius.md, paddingVertical: 16, alignItems: "center", marginTop: 4 },
  primaryText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  link: { color: colors.brand, textAlign: "center", marginTop: spacing.md, fontWeight: "600" },
  guest: { color: colors.textMuted, textAlign: "center", marginTop: spacing.md, fontWeight: "600" },
  orRow: { flexDirection: "row", alignItems: "center", marginVertical: spacing.lg, gap: 10 },
  tgBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: TG, borderRadius: radius.lg, height: 58,
    shadowColor: TG, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  tgBtnText: { color: "#fff", fontWeight: "900", fontSize: 16 },
  afzallik: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: spacing.md },
  afzallikText: { color: colors.textMuted, fontSize: font.small, fontWeight: "600", flexShrink: 1, textAlign: "center" },
  boshqaBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: spacing.xl, paddingVertical: 10 },
  boshqaText: { color: colors.textMuted, fontWeight: "700" },
  kutish: { backgroundColor: colors.bg, borderRadius: 24, padding: spacing.xl, alignItems: "stretch", ...border.hair },
  tgDoira: { width: 64, height: 64, borderRadius: 32, backgroundColor: TG, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  kutishTitle: { fontSize: font.h2, fontWeight: "900", color: colors.text, textAlign: "center", marginTop: spacing.md, marginBottom: spacing.lg },
  qadam: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: spacing.md },
  qadamRaqam: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#E6F4FB", alignItems: "center", justifyContent: "center" },
  qadamRaqamText: { color: TG, fontWeight: "900", fontSize: font.small },
  qadamText: { flex: 1, color: colors.text, fontWeight: "600", fontSize: font.body },
  kutishHolat: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginVertical: spacing.md },
  kutishHolatText: { color: colors.textMuted, fontWeight: "700" },
  tgIkkinchi: { borderRadius: radius.md, paddingVertical: 14, alignItems: "center", borderWidth: 1.5, borderColor: TG },
  tgIkkinchiText: { color: TG, fontWeight: "800" },
  line: { flex: 1, height: 1, backgroundColor: colors.line },
  or: { color: colors.textMuted },
  social: { backgroundColor: colors.bg, borderRadius: radius.md, paddingVertical: 15, alignItems: "center", marginBottom: spacing.md, ...border.hair },
  socialText: { fontWeight: "700", color: colors.text },
});
