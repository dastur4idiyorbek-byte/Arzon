/** Ilova haqida (Sozlamalar ichidan). */
import React from "react";
import { View, StyleSheet, Image, ScrollView } from "react-native";
import { Text } from "../ui/Matn";
import Constants from "expo-constants";
import { colors, radius, spacing, font, border } from "../theme";

const BANDLAR = [
  ["storefront-outline", "Ko'p sotuvchili bozor", "Pro magazinlar va oshxonalar bir ilovada."],
  ["shield-checkmark-outline", "Tasdiqlangan sotuvchilar", "Har bir sotuvchi pasport orqali tekshiriladi."],
  ["paper-plane-outline", "Telegram orqali kirish", "Bepul, SMS kerak emas."],
] as const;

export default function AboutScreen() {
  const versiya = Constants.expoConfig?.version || "1.0.0";
  return (
    <ScrollView style={s.container} contentContainerStyle={s.ichi}>
      <Image source={require("../../assets/icon.png")} style={s.logoImg} />
      <Text style={s.logo}>ARZON</Text>
      <Text style={s.sub}>Arzon narx · Sifatli mahsulot · Tez yetkazish</Text>
      <View style={s.karta}>
        {BANDLAR.map(([, nom, matn]) => (
          <View key={nom} style={s.band}>
            <Text style={s.bandNom}>{nom}</Text>
            <Text style={s.bandMatn}>{matn}</Text>
          </View>
        ))}
      </View>
      <Text style={s.versiya}>Versiya {versiya}</Text>
      <Text style={s.copy}>© {new Date().getFullYear()} ARZON</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  ichi: { padding: spacing.xl, alignItems: "stretch" },
  logoImg: { width: 88, height: 88, borderRadius: radius.xl, alignSelf: "center", marginTop: spacing.lg },
  logo: { fontSize: 30, fontWeight: "900", color: colors.brand, textAlign: "center", letterSpacing: 2, marginTop: spacing.md },
  sub: { textAlign: "center", color: colors.textMuted, fontSize: font.small, marginBottom: spacing.xl },
  karta: { backgroundColor: colors.bg, borderRadius: 22, padding: spacing.lg, gap: spacing.lg, ...border.hair },
  band: { gap: 2 },
  bandNom: { fontWeight: "900", color: colors.text, fontSize: font.body },
  bandMatn: { color: colors.textMuted, fontSize: font.small },
  versiya: { textAlign: "center", color: colors.textMuted, fontWeight: "700", marginTop: spacing.xl },
  copy: { textAlign: "center", color: colors.textFaint, fontSize: font.small, marginTop: 4 },
});
