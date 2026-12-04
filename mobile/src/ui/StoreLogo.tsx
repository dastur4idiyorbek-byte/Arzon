/**
 * Magazin vizual qismlari: dumaloq logotip va do'kon rasmi.
 * Katalogdagi magazin kartochkasi ham, magazin sahifasi ham shularni ishlatadi —
 * ikkala joyda ko'rinish bir xil bo'lsin.
 */
import React from "react";
import { View, Text, Image, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";
import { toliqUrl } from "../types";

/** "Zamon Market" → "ZM", "ARZON" → "AR". */
export function bosHarflar(nomi?: string | null): string {
  const sozlar = (nomi || "").trim().split(/\s+/).filter(Boolean);
  if (sozlar.length === 0) return "?";
  if (sozlar.length === 1) return sozlar[0].slice(0, 2).toUpperCase();
  return (sozlar[0][0] + sozlar[1][0]).toUpperCase();
}

/** Dumaloq logotip; logotip yo'q bo'lsa — nomning bosh harflari. Oq halqa rasm ustida ajratib turadi. */
export function DokonLogotip({ uri, nomi, size = 44, halqa = 3, style }: {
  uri?: string | null; nomi?: string | null; size?: number; halqa?: number; style?: StyleProp<ViewStyle>;
}) {
  const url = toliqUrl(uri);
  const ichki = size - halqa * 2;
  return (
    <View style={[s.halqa, { width: size, height: size, borderRadius: size / 2, padding: halqa }, style]}>
      <View style={[s.ichki, { width: ichki, height: ichki, borderRadius: ichki / 2 }]}>
        {url
          ? <Image source={{ uri: url }} style={{ width: ichki, height: ichki }} resizeMode="cover" />
          : <Text style={[s.harf, { fontSize: Math.max(11, ichki * 0.36) }]}>{bosHarflar(nomi)}</Text>}
      </View>
    </View>
  );
}

/** Do'kon rasmi; rasm yo'q bo'lsa — yumshoq fon ustida do'kon belgisi. */
export function DokonRasmi({ uri, kafe = false, ikonka = 36, style }: {
  uri?: string | null; kafe?: boolean; ikonka?: number; style?: StyleProp<ViewStyle>;
}) {
  const url = toliqUrl(uri);
  return (
    <View style={[s.rasm, style]}>
      {url
        ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        : <Ionicons name={kafe ? "restaurant-outline" : "storefront-outline"} size={ikonka} color={colors.textFaint} />}
    </View>
  );
}

const s = StyleSheet.create({
  halqa: {
    backgroundColor: colors.bg,
    shadowColor: "#0F1115", shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3,
  },
  ichki: { overflow: "hidden", backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  harf: { color: colors.brand, fontWeight: "900", letterSpacing: 0.3 },
  rasm: { overflow: "hidden", backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
});
