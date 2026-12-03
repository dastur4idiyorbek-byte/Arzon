import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Platform, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api, xatoMatni } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { useAuth, AuthUser } from "../auth/AuthContext";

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

/** Kirish / ro'yxatdan o'tish / parolni tiklash. Mehmon uchun alohida ekran sifatida ochiladi. */
export default function LoginScreen({ navigation }: any) {
  const { signInWithToken } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [parol, setParol] = useState("");
  const [ism, setIsm] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);

  function yopish() {
    if (navigation?.canGoBack?.()) navigation.goBack();
  }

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
          <View style={styles.orRow}><View style={styles.line} /><Text style={styles.or}>yoki</Text><View style={styles.line} /></View>
          <TouchableOpacity style={styles.social} onPress={() => socialSoon("Google")}>
            <Text style={styles.socialText}>Google bilan kirish</Text>
          </TouchableOpacity>
          {Platform.OS === "ios" && (
            <TouchableOpacity style={[styles.social, { backgroundColor: "#000" }]} onPress={() => socialSoon("Apple")}>
              <Text style={[styles.socialText, { color: "#fff" }]}>Apple bilan kirish</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={yopish}><Text style={styles.guest}>Mehmon sifatida davom etish</Text></TouchableOpacity>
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
  line: { flex: 1, height: 1, backgroundColor: colors.line },
  or: { color: colors.textMuted },
  social: { backgroundColor: colors.bg, borderRadius: radius.md, paddingVertical: 15, alignItems: "center", marginBottom: spacing.md, ...border.hair },
  socialText: { fontWeight: "700", color: colors.text },
});
