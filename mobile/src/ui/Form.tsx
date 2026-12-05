/** Forma uchun umumiy bo'laklar: maydon, rasm yuklash, tanlov tugmalari, holat yorlig'i. */
import React, { useState } from "react";
import { View, TextInput, TouchableOpacity, Image, StyleSheet, ActivityIndicator, TextInputProps } from "react-native";
import { Text } from "./Matn";
import { colors, radius, spacing, font, border } from "../theme";
import { toliqUrl } from "../types";
import { pickImage, uploadImage } from "../upload";

export function Label({ children }: { children: React.ReactNode }) {
  return <Text style={s.label}>{children}</Text>;
}

export function Input(props: TextInputProps & { label?: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ marginBottom: spacing.md }}>
      {label ? <Label>{label}</Label> : null}
      <TextInput placeholderTextColor={colors.textFaint} {...rest}
        style={[s.input, rest.multiline && { height: 90, textAlignVertical: "top", paddingTop: 12 }, style]} />
    </View>
  );
}

/** Rasm yuklash maydoni: tanlaydi, serverga yuklaydi va `url` ni qaytaradi. */
export function ImageField({ label, value, onChange, maxfiy = false, kvadrat = false, dumaloq = false, size = 96 }: {
  label: string; value?: string | null; onChange: (url: string | null) => void;
  /** dumaloq — logotip uchun: kvadrat kesiladi va aylana ko'rinishda chiqadi. */
  maxfiy?: boolean; kvadrat?: boolean; dumaloq?: boolean; size?: number;
}) {
  const r = dumaloq ? size / 2 : radius.md;
  const [busy, setBusy] = useState(false);
  async function tanla() {
    const a = await pickImage(false, kvadrat || dumaloq);
    if (!a) return;
    setBusy(true);
    const url = await uploadImage(a, maxfiy);
    setBusy(false);
    if (url) onChange(url);
  }
  const uri = toliqUrl(value);
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Label>{label}</Label>
      <TouchableOpacity onPress={tanla} style={[s.imgBox, { width: size, height: size, borderRadius: r }]} activeOpacity={0.8}>
        {busy ? <ActivityIndicator color={colors.brand} />
          : uri && !maxfiy ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: r }} />
          : value ? <Text style={s.imgOk}>✅ Yuklandi{"\n"}(almashtirish)</Text>
          : <Text style={s.imgPlus}>＋{"\n"}Rasm</Text>}
      </TouchableOpacity>
    </View>
  );
}

export function Chips({ items, value, onChange }: {
  items: { key: string; label: string }[]; value: string | null; onChange: (k: string) => void;
}) {
  return (
    <View style={s.chips}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <TouchableOpacity key={it.key} onPress={() => onChange(it.key)} style={[s.chip, on && s.chipOn]}>
            <Text style={[s.chipText, on && { color: "#fff" }]}>{it.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function Badge({ text, tone = "ok" }: { text: string; tone?: "ok" | "warn" | "bad" | "info" }) {
  const map = {
    ok: [colors.storeSoft, colors.store], warn: [colors.goldSoft, colors.warn],
    bad: [colors.saleSoft, colors.sale], info: [colors.infoSoft, colors.info],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[s.badge, { backgroundColor: bg }]}>
      <Text style={{ color: fg, fontWeight: "800", fontSize: font.tiny }}>{text}</Text>
    </View>
  );
}

export function PrimaryButton({ label, onPress, disabled, busy, tone = "brand" }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean; tone?: "brand" | "store" | "sale";
}) {
  const bg = tone === "store" ? colors.store : tone === "sale" ? colors.sale : colors.brand;
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled || busy} activeOpacity={0.85}
      style={[s.primary, { backgroundColor: bg, opacity: disabled || busy ? 0.5 : 1 }]}>
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{label}</Text>}
    </TouchableOpacity>
  );
}

export const sana = (iso?: string | null) => (iso ? iso.slice(0, 10) : "—");

const s = StyleSheet.create({
  label: { fontSize: font.small, fontWeight: "700", color: colors.textMuted, marginBottom: 6 },
  input: {
    backgroundColor: colors.bg, borderRadius: radius.md, paddingHorizontal: 14, height: 48,
    fontSize: font.body, color: colors.text, ...border.hair,
  },
  imgBox: {
    borderRadius: radius.md, backgroundColor: colors.secondaryBg, alignItems: "center",
    justifyContent: "center", ...border.hair, borderStyle: "dashed",
  },
  imgPlus: { color: colors.textMuted, textAlign: "center", fontWeight: "700", fontSize: font.small },
  imgOk: { color: colors.store, textAlign: "center", fontWeight: "700", fontSize: font.tiny },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: spacing.md },
  chip: { paddingHorizontal: 14, height: 38, borderRadius: radius.pill, backgroundColor: colors.secondaryBg, justifyContent: "center" },
  chipOn: { backgroundColor: colors.brand },
  chipText: { color: colors.textMuted, fontWeight: "700", fontSize: 13 },
  badge: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.xs },
  primary: { borderRadius: radius.md, height: 52, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  primaryText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
