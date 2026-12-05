/** Yulduzcha baho: ko'rsatish (yarim yulduz bilan), kartochka qatori va bosib tanlash. */
import React from "react";
import { View, StyleSheet, TouchableOpacity } from "react-native";
import { Text } from "./Matn";
import { Ionicons } from "./Ikonka";
import { colors, font } from "../theme";

export const YULDUZ = "#FFB800";

/** 4.3 → ★★★★☆ (yarim yulduz 0.25–0.75 oralig'ida). */
export function Yulduzlar({ baho, size = 14 }: { baho: number; size?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 1 }}>
      {[1, 2, 3, 4, 5].map((i) => {
        const qoldiq = baho - (i - 1);
        const nom = qoldiq >= 0.75 ? "star" : qoldiq >= 0.25 ? "star-half" : "star-outline";
        return <Ionicons key={i} name={nom} size={size} color={nom === "star-outline" ? colors.line : YULDUZ} />;
      })}
    </View>
  );
}

/** Kartochkadagi ixcham qator: «★ 4.8 (23) · 120 ta sotildi». Fikr ham, sotuv ham bo'lmasa — hech narsa. */
export function ReytingQator({ reyting, soni, sotilgan }: { reyting?: number | null; soni?: number; sotilgan?: number }) {
  const bor = reyting != null && !!soni;
  if (!bor && !sotilgan) return <View style={{ height: 16 }} />;
  return (
    <View style={s.qator}>
      {bor && (
        <>
          <Ionicons name="star" size={12} color={YULDUZ} />
          <Text style={s.baho}>{reyting!.toFixed(1)}</Text>
          <Text style={s.soni}>({soni})</Text>
        </>
      )}
      {bor && !!sotilgan && <Text style={s.soni}>·</Text>}
      {!!sotilgan && <Text style={s.soni} numberOfLines={1}>{sotilgan} ta sotildi</Text>}
    </View>
  );
}

/** Bosib baho tanlash (fikr yozish oynasida). */
export function YulduzTanlash({ baho, onChange, size = 36 }: { baho: number; onChange: (b: number) => void; size?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 6, justifyContent: "center" }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <TouchableOpacity key={i} onPress={() => onChange(i)} hitSlop={4} activeOpacity={0.7}>
          <Ionicons name={i <= baho ? "star" : "star-outline"} size={size} color={i <= baho ? YULDUZ : colors.line} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

export const BAHO_MATNI = ["", "Juda yomon", "Yomon", "O'rtacha", "Yaxshi", "A'lo"];

const s = StyleSheet.create({
  qator: { flexDirection: "row", alignItems: "center", gap: 3, height: 16 },
  baho: { fontSize: font.tiny + 1, fontWeight: "800", color: colors.text },
  soni: { fontSize: font.tiny + 1, color: colors.textFaint, fontWeight: "600" },
});
