/**
 * Tarif tanlash — zamonaviy obuna sahifalari (masalan Claude) uslubida:
 *   tepada Lite | Pro | Kafe almashtirgichi, ostida faqat TANLANGAN tarifning bitta aniq kartochkasi
 *   (belgi, nom, qisqa shior, narx, nimalar kiradi), keyin ixcham «Solishtirish» jadvali va
 *   pastda doim ko'rinib turadigan bitta tugma.
 * Do'koni bor sotuvchi uchun: joriy tarif belgilanadi, tugma «Obunani uzaytirish» yoki «Pro'ga o'tish» bo'ladi.
 */
import React, { useEffect, useMemo, useState } from "react";
import { View, StyleSheet, TouchableOpacity, ScrollView } from "react-native";
import { Text } from "../ui/Matn";
import { Ionicons } from "../ui/Ikonka";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { money } from "../api";
import { colors, radius, spacing, font, tracking, border, shadow } from "../theme";
import { PrimaryButton } from "../ui/Form";

export type Tarif = { id: number; turi: string; nomi: string; mahsulot_limiti: number | null; oylik_narx: number; tavsif?: string | null };
type Ikon = keyof typeof Ionicons.glyphMap;

type Malumot = {
  nom: string; shior: string; ikon: Ikon; rang: string; fon: string;
  sarlavha: string; imkoniyat: string[]; qadamlar: string;
};

const MALUMOT: Record<string, Malumot> = {
  lite: {
    nom: "Lite", shior: "Sotishni tez boshlash uchun", ikon: "leaf", rang: colors.store, fon: colors.storeSoft,
    sarlavha: "Nimalar kiradi",
    imkoniyat: ["Tovarlaringiz umumiy katalogda chiqadi", "Buyurtmalar va to'lovlarni boshqarish", "Promo kodlar va statistika"],
    qadamlar: "4 qadam: ism, pasport, selfi, to'lov",
  },
  pro: {
    nom: "Pro", shior: "O'z magaziningiz yoki oshxonangiz", ikon: "sparkles", rang: colors.brand, fon: colors.brandSoft,
    sarlavha: "Lite'dagi hamma narsa, qo'shimcha",
    imkoniyat: [
      "Magazin YOKI oshxona (kafe) ochish — o'zingiz tanlaysiz",
      "Magazin: katalog tepasida kartochka va alohida sahifa",
      "Oshxona: «Taomlar» bo'limida menyu, Ochiq/Yopiq, tayyorlanish vaqti",
      "Rasm, logotip, manzil, ish vaqti, telefon",
    ],
    qadamlar: "7 qadam: shaxs, pasport, selfi, magazin yoki oshxona, ma'lumotlar, rasmlar, to'lov",
  },
  kafe: {
    nom: "Kafe", shior: "Oshxona va kafelar uchun", ikon: "restaurant", rang: colors.info, fon: colors.info + "14",
    sarlavha: "Nimalar kiradi",
    imkoniyat: ["«Taomlar» bo'limida oshxonangiz kartochkasi", "Menyu, Ochiq/Yopiq holati, tayyorlanish vaqti", "Oshxona sahifasi: rasm, logotip, manzil"],
    qadamlar: "6 qadam: shaxs, pasport, selfi, oshxona, rasmlar, to'lov",
  },
};
const mal = (turi: string) => MALUMOT[turi] || MALUMOT.lite;

/** Solishtirish jadvali qatorlari: har tarif turi uchun qiymat. */
const SOLISHTIR: [string, (t: Tarif) => string | boolean][] = [
  ["Oylik narx", (t) => `${money(t.oylik_narx)}`],
  ["Mahsulot", (t) => (t.mahsulot_limiti == null ? "Cheksiz" : `${t.mahsulot_limiti} ta`)],
  ["Umumiy katalogda", () => true],
  ["Alohida sahifa", (t) => t.turi !== "lite"],
  ["Katalog tepasida", (t) => t.turi === "pro"],
  ["Oshxona ochish", (t) => t.turi !== "lite"],
];

export default function TarifTanlash({ tariflar, joriy, kutilmoqda, onTanla, pastki }: {
  tariflar: Tarif[];
  /** Do'koni bor sotuvchining hozirgi tarifi (lite/pro/kafe), yo'q bo'lsa null. */
  joriy: string | null;
  /** Ko'rib chiqilayotgan ariza bormi. */
  kutilmoqda: boolean;
  onTanla: (t: Tarif, sorovTuri: "yangi" | "yangilash" | "pro_otish") => void;
  /** Sahifa oxirida ko'rsatiladigan qism (masalan «Mening arizalarim»). */
  pastki?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const boshlangich = useMemo(
    () => tariflar.find((t) => t.turi === joriy) || tariflar.find((t) => t.turi === "pro") || tariflar[0] || null,
    [tariflar, joriy],
  );
  const [tanlanganId, setTanlanganId] = useState<number | null>(boshlangich?.id ?? null);
  useEffect(() => { if (tanlanganId == null && boshlangich) setTanlanganId(boshlangich.id); }, [boshlangich, tanlanganId]);
  const t = tariflar.find((x) => x.id === tanlanganId) || boshlangich;

  if (!t) {
    return (
      <View style={[s.container, { alignItems: "center", justifyContent: "center", padding: spacing.xl }]}>
        <Ionicons name="pricetags-outline" size={40} color={colors.textFaint} />
        <Text style={[s.izoh, { marginTop: spacing.md }]}>Tariflar hozircha yo'q.</Text>
      </View>
    );
  }

  const m = mal(t.turi);
  const limit = t.mahsulot_limiti == null ? "Cheksiz mahsulot" : `${t.mahsulot_limiti} tagacha mahsulot`;
  const joriyMi = joriy === t.turi;

  // Pastdagi tugma: kim va qaysi tarifni tanlaganiga qarab.
  let tugma: { label: string; onPress?: () => void };
  if (!joriy) tugma = { label: `${m.nom} bilan boshlash`, onPress: () => onTanla(t, "yangi") };
  else if (joriyMi) tugma = { label: "Obunani uzaytirish", onPress: () => onTanla(t, "yangilash") };
  else if (joriy === "lite" && t.turi === "pro") tugma = { label: "Pro'ga o'tish", onPress: () => onTanla(t, "pro_otish") };
  else tugma = { label: `Joriy tarifingiz: ${mal(joriy).nom}` };

  return (
    <View style={s.container}>
      <ScrollView contentContainerStyle={s.ichi}>
        <Text style={s.sarlavha}>{joriy ? "Obuna va tariflar" : "Tarifni tanlang"}</Text>
        <Text style={s.izoh}>Oyiga bir marta to'lov. Muddati tugashidan oldin uzaytirasiz.</Text>

        {/* Almashtirgich: Lite | Pro | Kafe */}
        {tariflar.length > 1 && (
          <View style={s.segment}>
            {tariflar.map((x) => {
              const on = x.id === t.id;
              return (
                <TouchableOpacity key={x.id} style={[s.segBtn, on && s.segOn]} onPress={() => setTanlanganId(x.id)} activeOpacity={0.8}>
                  <Text style={[s.segText, on && { color: colors.text }]} numberOfLines={1}>{x.nomi || mal(x.turi).nom}</Text>
                  {x.turi === joriy && <View style={s.segNuqta} />}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Tanlangan tarif kartochkasi */}
        <View style={[s.karta, t.turi === "pro" && { borderColor: colors.brand + "55" }]}>
          <View style={s.kartaBosh}>
            <View style={[s.ikon, { backgroundColor: m.fon }]}><Ionicons name={m.ikon} size={22} color={m.rang} /></View>
            {joriyMi ? <Chip text="Joriy tarif" rang={colors.store} fon={colors.storeSoft} />
              : t.turi === "pro" ? <Chip text="Tavsiya etiladi" rang={colors.brand} fon={colors.brandSoft} /> : null}
          </View>
          <Text style={s.nom}>{t.nomi || m.nom}</Text>
          <Text style={s.shior}>{m.shior}</Text>

          <View style={s.narxQator}>
            <Text style={s.narx}>{money(t.oylik_narx)}</Text>
            <Text style={s.narxIzoh}>so'm / oy</Text>
          </View>

          <View style={s.chiziq} />

          <Text style={s.kiradi}>{m.sarlavha}:</Text>
          {[...m.imkoniyat, limit].map((a) => (
            <View key={a} style={s.band}>
              <Ionicons name="checkmark" size={17} color={m.rang} />
              <Text style={s.bandText}>{a}</Text>
            </View>
          ))}
          {!!t.tavsif && <Text style={s.tavsif}>{t.tavsif}</Text>}

          {!joriy && (
            <View style={s.qadam}>
              <Ionicons name="time-outline" size={14} color={colors.textMuted} />
              <Text style={s.qadamText}>Ro'yxatdan o'tish — {m.qadamlar}</Text>
            </View>
          )}
        </View>

        {/* Solishtirish */}
        {tariflar.length > 1 && (
          <View style={s.jadval}>
            <Text style={s.jadvalSarlavha}>Solishtirish</Text>
            <View style={s.jQator}>
              <Text style={[s.jNom, { color: colors.textFaint }]} />
              {tariflar.map((x) => (
                <Text key={x.id} style={[s.jUstun, s.jBosh, x.id === t.id && { color: mal(x.turi).rang }]} numberOfLines={1}>
                  {x.nomi || mal(x.turi).nom}
                </Text>
              ))}
            </View>
            {SOLISHTIR.map(([nom, f]) => (
              <View key={nom} style={[s.jQator, s.jChiziq]}>
                <Text style={s.jNom} numberOfLines={2}>{nom}</Text>
                {tariflar.map((x) => {
                  const v = f(x);
                  const on = x.id === t.id;
                  return (
                    <View key={x.id} style={[s.jUstunQuti, on && s.jUstunOn]}>
                      {typeof v === "boolean"
                        ? <Ionicons name={v ? "checkmark" : "remove"} size={16} color={v ? (on ? mal(x.turi).rang : colors.text) : colors.textFaint} />
                        : <Text style={[s.jQiymat, on && { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{v}</Text>}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        )}

        {pastki}
      </ScrollView>

      {/* Doim ko'rinib turadigan tugma */}
      <View style={[s.pastki, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        {kutilmoqda && !joriy && <Text style={s.kutish}>⏳ Oldingi arizangiz ko'rib chiqilmoqda</Text>}
        <PrimaryButton label={tugma.label} onPress={tugma.onPress || (() => {})} disabled={!tugma.onPress}
          tone={t.turi === "pro" ? "brand" : "store"} />
        <Text style={s.pastIzoh}>
          {money(t.oylik_narx)} so'm / oy · to'lovdan so'ng super-admin tasdiqlaydi
        </Text>
      </View>
    </View>
  );
}

function Chip({ text, rang, fon }: { text: string; rang: string; fon: string }) {
  return <View style={[s.chip, { backgroundColor: fon }]}><Text style={[s.chipText, { color: rang }]}>{text}</Text></View>;
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  ichi: { padding: spacing.lg, paddingBottom: spacing.xl },
  sarlavha: { fontSize: font.h1 + 2, fontWeight: "900", color: colors.text, letterSpacing: tracking.h1 },
  izoh: { color: colors.textMuted, fontSize: font.small, marginTop: 4 },

  segment: { flexDirection: "row", backgroundColor: colors.secondaryBg, borderRadius: radius.pill, padding: 4, marginTop: spacing.lg },
  segBtn: { flex: 1, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 },
  segOn: { backgroundColor: colors.bg, ...shadow.sm },
  segText: { fontWeight: "800", color: colors.textMuted, fontSize: font.body },
  segNuqta: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.store },

  karta: { backgroundColor: colors.bg, borderRadius: 26, padding: spacing.xl, marginTop: spacing.lg, ...border.hair, ...shadow.sm },
  kartaBosh: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  ikon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  chip: { paddingHorizontal: 10, height: 26, borderRadius: radius.pill, justifyContent: "center" },
  chipText: { fontSize: 11.5, fontWeight: "900", letterSpacing: 0.2 },
  nom: { fontSize: 26, fontWeight: "900", color: colors.text, letterSpacing: tracking.h1, marginTop: spacing.md },
  shior: { color: colors.textMuted, fontSize: font.body, marginTop: 2 },
  narxQator: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: spacing.lg },
  narx: { fontSize: 36, fontWeight: "900", color: colors.text, letterSpacing: tracking.hero },
  narxIzoh: { color: colors.textMuted, fontWeight: "700", fontSize: font.body },
  chiziq: { height: 1, backgroundColor: colors.lineSoft, marginVertical: spacing.lg },
  kiradi: { fontWeight: "800", color: colors.text, fontSize: font.small + 1, marginBottom: 4 },
  band: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 8 },
  bandText: { flex: 1, color: colors.text, fontSize: font.body, lineHeight: 20 },
  tavsif: { marginTop: spacing.md, color: colors.textMuted, fontSize: font.small, lineHeight: 18 },
  qadam: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.lg, backgroundColor: colors.bgSoft, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  qadamText: { flex: 1, color: colors.textMuted, fontSize: font.small, fontWeight: "600" },

  jadval: { backgroundColor: colors.bg, borderRadius: 22, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, marginTop: spacing.lg, ...border.hair },
  jadvalSarlavha: { fontWeight: "900", color: colors.text, fontSize: font.body, marginBottom: spacing.sm },
  jQator: { flexDirection: "row", alignItems: "center", minHeight: 38 },
  jChiziq: { borderTopWidth: 1, borderTopColor: colors.lineSoft },
  jNom: { flex: 1.4, color: colors.textMuted, fontSize: font.small, fontWeight: "600", paddingRight: 6 },
  jUstun: { flex: 1, textAlign: "center" },
  jBosh: { fontWeight: "900", color: colors.textMuted, fontSize: font.small },
  jUstunQuti: { flex: 1, alignSelf: "stretch", alignItems: "center", justifyContent: "center", paddingHorizontal: 2 },
  jUstunOn: { backgroundColor: colors.bgSoft },
  jQiymat: { color: colors.textMuted, fontWeight: "800", fontSize: font.small },

  pastki: { backgroundColor: colors.bg, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  kutish: { color: colors.warn, fontWeight: "700", fontSize: font.small, textAlign: "center", marginBottom: spacing.sm },
  pastIzoh: { color: colors.textFaint, fontSize: font.tiny, textAlign: "center", marginTop: 6 },
});
