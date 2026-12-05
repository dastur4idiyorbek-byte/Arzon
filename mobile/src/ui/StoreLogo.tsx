/**
 * Magazin vizual qismlari: dumaloq logotip va do'kon rasmi.
 * Katalogdagi magazin kartochkasi ham, magazin sahifasi ham shularni ishlatadi —
 * ikkala joyda ko'rinish bir xil bo'lsin.
 */
import React, { useState } from "react";
import { View, Image, StyleSheet, StyleProp, ViewStyle, ScrollView } from "react-native";
import { Text } from "./Matn";
import { Ionicons } from "./Ikonka";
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

/**
 * Do'kon rasmlari karuseli (kvadrat): surib keyingi rasmga o'tiladi, pastda nuqtalar.
 * Sahifaga har kirilganda birinchi (asosiy) rasmdan boshlanadi.
 */
export function DokonKarusel({ rasmlar, kafe = false, size, style }: {
  rasmlar: (string | null | undefined)[]; kafe?: boolean; size: number; style?: StyleProp<ViewStyle>;
}) {
  const urllar = rasmlar.map((u) => toliqUrl(u)).filter(Boolean) as string[];
  const [joriy, setJoriy] = useState(0);
  if (urllar.length <= 1) return <DokonRasmi uri={rasmlar[0]} kafe={kafe} ikonka={Math.round(size / 4)} style={[{ width: size, height: size }, style]} />;
  return (
    <View style={[s.rasm, { width: size, height: size }, style]}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ width: size, height: size }}
        onMomentumScrollEnd={(e) => setJoriy(Math.round(e.nativeEvent.contentOffset.x / size))}>
        {urllar.map((u, i) => <Image key={u + i} source={{ uri: u }} style={{ width: size, height: size }} resizeMode="cover" />)}
      </ScrollView>
      <View style={s.nuqtalar} pointerEvents="none">
        {urllar.map((_, i) => <View key={i} style={[s.nuqta, i === joriy && s.nuqtaOn]} />)}
      </View>
      <View style={s.hisob} pointerEvents="none"><Text style={s.hisobText}>{joriy + 1}/{urllar.length}</Text></View>
    </View>
  );
}

const s = StyleSheet.create({
  nuqtalar: { position: "absolute", bottom: 10, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 5 },
  nuqta: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.6)" },
  nuqtaOn: { width: 16, backgroundColor: "#fff" },
  hisob: { position: "absolute", top: 8, left: 8, backgroundColor: "rgba(0,0,0,0.45)", borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  hisobText: { color: "#fff", fontSize: 10.5, fontWeight: "800" },
  halqa: {
    backgroundColor: colors.bg,
    shadowColor: "#0F1115", shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3,
  },
  ichki: { overflow: "hidden", backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  harf: { color: colors.brand, fontWeight: "900", letterSpacing: 0.3 },
  rasm: { overflow: "hidden", backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
});
