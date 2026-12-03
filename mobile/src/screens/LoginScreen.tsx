import React, { useEffect, useRef, useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, Image, ActivityIndicator, Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api, xatoMatni } from "../api";
import { colors, radius, spacing, font, shadow, border } from "../theme";
import { useAuth } from "../auth/AuthContext";

type StartResp = { token: string; bot_url: string; muddat_soniya: number };
type PollResp = { holat: "kutilmoqda" | "tasdiqlandi"; token?: string; user?: AuthUser; roles?: string[] };

export default function LoginScreen({ navigation }: any) {
  const { signInWithToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const active = useRef(true);

  useEffect(() => () => { active.current = false; }, []);

  async function startTelegram() {
    if (busy) return;
    setBusy(true);
    const started = await api<StartResp>("/api/auth/telegram/start", { method: "POST" });
    if (!started.ok || !started.data?.token || !started.data.bot_url) {
      setBusy(false);
      Alert.alert("Telegramga ulanish", xatoMatni(started.status, started.data));
      return;
    }
    try {
      await Linking.openURL(started.data.bot_url);
    } catch {
      setBusy(false);
      Alert.alert("Telegram ochilmadi", "Telegram ilovasi yoki brauzer mavjudligini tekshiring.");
      return;
    }
    setBusy(false);
    setWaiting(true);
    const deadline = Date.now() + Math.max(30, started.data.muddat_soniya || 120) * 1000;
    while (active.current && Date.now() < deadline) {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      await new Promise(resolve => setTimeout(resolve, 2000));
      if (!active.current) return;
      const result = await api<PollResp>("/api/auth/telegram/poll", {
        method: "POST", body: { token: started.data!.token },
      });
      if (result.ok && result.data?.holat === "tasdiqlandi" && result.data.token && result.data.user) {
        await signInWithToken(result.data.token, result.data.user, result.data.roles || []);
        setWaiting(false);
        navigation?.goBack?.();
        return;
      }
      if (result.status === 410) break;
      if (result.status !== 0 && !result.ok && result.status !== 429) {
        setWaiting(false);
        Alert.alert("Kirish xatosi", xatoMatni(result.status, result.data));
        return;
      }
    }
    if (active.current) {
      setWaiting(false);
      Alert.alert("Havola muddati tugadi", "Telegram botda tasdiqlash tugamadi. Qaytadan urinib ko'ring.");
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.hero}>
        <Image source={require("../../assets/icon.png")} style={styles.logoImg} />
        <Text style={styles.logo}>ARZON</Text>
        <Text style={styles.sub}>Xarid qilishning qulay va ishonchli usuli</Text>
      </View>
      <View style={styles.card}>
        <View style={styles.telegramIcon}><Ionicons name="paper-plane" size={28} color="#fff" /></View>
        <Text style={styles.title}>Telegram orqali kirish</Text>
        <Text style={styles.description}>
          Tugmani bosing, ARZON botiga o‘ting va kirishni tasdiqlang. Tasdiqlangandan so‘ng ilova avtomatik ochiladi.
        </Text>
        <TouchableOpacity style={[styles.primary, (busy || waiting) && styles.disabled]} onPress={startTelegram} disabled={busy || waiting}>
          {busy ? <ActivityIndicator color="#fff" /> : <Ionicons name="logo-telegram" color="#fff" size={20} />}
          <Text style={styles.primaryText}>{busy ? "Ulanmoqda..." : "Telegram bilan davom etish"}</Text>
        </TouchableOpacity>
        {waiting && (
          <View style={styles.waiting}>
            <ActivityIndicator color={colors.brand} />
            <View style={{flex:1}}>
              <Text style={styles.waitTitle}>Tasdiqlash kutilmoqda</Text>
              <Text style={styles.waitText}>Botda tasdiqlang. Havola {remaining} soniyada eskiradi.</Text>
            </View>
          </View>
        )}
      </View>
      <TouchableOpacity style={styles.guest} onPress={() => navigation?.goBack?.()}>
        <Text style={styles.guestText}>Hozircha mehmon sifatida davom etish</Text>
        <Ionicons name="arrow-forward" size={17} color={colors.textMuted} />
      </TouchableOpacity>
      <Text style={styles.foot}>Hisobingiz xavfsizligi Telegram orqali tasdiqlanadi.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: colors.bgSoft, padding: spacing.xl, justifyContent: "center" },
  hero: { alignItems: "center", marginBottom: spacing.xl },
  logoImg: { width: 82, height: 82, borderRadius: radius.xl, marginBottom: 10 },
  logo: { fontSize: 32, fontWeight: "900", color: colors.brand, letterSpacing: 2 },
  sub: { textAlign: "center", color: colors.textMuted, marginTop: 5, fontSize: font.small },
  card: { backgroundColor: colors.bg, borderRadius: 24, padding: spacing.xl, alignItems: "center", ...border.hair, ...shadow.md },
  telegramIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: "#229ED9", alignItems: "center", justifyContent: "center", marginBottom: 15 },
  title: { fontSize: 21, fontWeight: "900", color: colors.text },
  description: { color: colors.textMuted, textAlign: "center", lineHeight: 21, marginTop: 9, marginBottom: 20 },
  primary: { width: "100%", minHeight: 52, backgroundColor: "#229ED9", borderRadius: 15, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, ...shadow.sm },
  primaryText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  disabled: { opacity: 0.65 },
  waiting: { flexDirection: "row", gap: 12, alignItems: "center", marginTop: 18, backgroundColor: colors.brandSoft, borderRadius: 14, padding: 13, width: "100%" },
  waitTitle: { color: colors.text, fontWeight: "800" },
  waitText: { color: colors.textMuted, fontSize: 12, marginTop: 3 },
  guest: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 7, paddingVertical: 20 },
  guestText: { color: colors.textMuted, fontWeight: "700" },
  foot: { color: colors.textFaint, fontSize: 11, textAlign: "center" },
});
