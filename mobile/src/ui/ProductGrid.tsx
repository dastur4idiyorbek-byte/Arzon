/** Mahsulot to'ri (2 ustun): Katalog, Taomlar va Magazin sahifasida bir xil ishlatiladi. */
import React, { useState } from "react";
import { View, StyleSheet, FlatList, Image, TouchableOpacity, RefreshControl } from "react-native";
import { Text } from "./Matn";
import { Ionicons } from "./Ikonka";
import { money } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { Press } from "./Press";
import { ChegirmaTaymer } from "./Glass";
import { Product, effPrice, rasmUrl, holatBelgisi, sotibBolmaydi, birlikQoshimcha } from "../types";
import { Badge } from "./Form";
import { ReytingQator } from "./Stars";
import { QaynoqLenta, qaynoqFaol } from "./Qaynoq";

/** "none" — serverning «Tavsiya» tartibi (reyting, sotilgani, chegirma, yangiligi bo'yicha). */
export type SortTartib = "none" | "reyting" | "asc" | "desc";
export const TARTIB_NOMI: Record<SortTartib, string> = { none: "Tavsiya", reyting: "Reyting", asc: "Arzon", desc: "Qimmat" };
export const KEYINGI_TARTIB: Record<SortTartib, SortTartib> = { none: "reyting", reyting: "asc", asc: "desc", desc: "none" };

export function saralash(list: Product[], t: SortTartib): Product[] {
  if (t === "none") return list;
  if (t === "reyting") {
    return [...list].sort((a, b) =>
      (b.reyting ?? 0) - (a.reyting ?? 0) || (b.sharhlar_soni ?? 0) - (a.sharhlar_soni ?? 0));
  }
  return [...list].sort((a, b) => (t === "asc" ? effPrice(a) - effPrice(b) : effPrice(b) - effPrice(a)));
}

function Card({ p, kafe, kafeOchiq, onOpen, onAdd }: {
  p: Product; kafe: boolean; kafeOchiq: boolean; onOpen: () => void; onAdd: () => void;
}) {
  const img = rasmUrl(p);
  const sotuv = effPrice(p);
  const qaynoq = qaynoqFaol(p);
  const foiz = p.umumiy_foiz || p.skidka_foizi || 0;
  const chegirma = foiz > 0;
  const blok = sotibBolmaydi(p, kafeOchiq);
  const holat = !kafe ? holatBelgisi(p) : null;
  return (
    <Press style={s.card} onPress={onOpen}>
      <View style={s.imgWrap}>
        {img ? <Image source={{ uri: img }} style={s.img} resizeMode="cover" /> : <Text style={s.noImg}>{kafe ? "🍔" : "🛍️"}</Text>}
        {chegirma && !qaynoq && <View style={s.saleTag}><Text style={s.saleText}>−{foiz}%</Text></View>}
        {p.stop_list && (
          <View style={s.over}><View style={s.pill}><Text style={s.pillText}>Tugadi</Text></View></View>
        )}
        {qaynoq && !blok && <QaynoqLenta p={p} />}
        {!qaynoq && chegirma && !!p.skidka_muddati && !blok && (
          <View style={s.taymer}><ChegirmaTaymer muddat={p.skidka_muddati} kichik /></View>
        )}
      </View>
      <View style={s.info}>
        {!!p.store_nomi && <Text style={s.store} numberOfLines={1}>{p.store_nomi}</Text>}
        <Text style={s.name} numberOfLines={2}>{p.nomi}</Text>
        <ReytingQator reyting={p.reyting} soni={p.sharhlar_soni} sotilgan={p.sotilgan} />
        {holat && <Badge text={holat.text} tone={holat.tone} />}
        {kafe && (
          <Text style={s.meta} numberOfLines={1}>
            {[p.porsiya, p.tayyorlanish_daq ? `⏱ ${p.tayyorlanish_daq} daq` : null].filter(Boolean).join(" · ")}
          </Text>
        )}
        <View style={s.priceRow}>
          <Text style={[s.price, qaynoq && { color: "#E11D2E" }]}>{money(sotuv)}</Text>
          <Text style={s.som}>{(p.variantlar || []).length ? "som dan" : "som"}{birlikQoshimcha(p)}</Text>
        </View>
        {sotuv < p.narxi ? <Text style={s.old}>{money(p.narxi)} som</Text> : <View style={{ height: 15 }} />}
        {blok ? (
          <View style={s.blok}><Text style={s.blokText} numberOfLines={2}>{blok}</Text></View>
        ) : (
          <TouchableOpacity style={s.addBtn} activeOpacity={0.85}
            onPress={() => (p.olcham || p.rang || (p.variantlar || []).length ? onOpen() : onAdd())}>
            <Ionicons name="bag-add-outline" size={16} color="#fff" />
            <Text style={s.addText}>Savatga</Text>
          </TouchableOpacity>
        )}
      </View>
    </Press>
  );
}

export function ProductGrid({ data, header, kafe = false, kafeOchiq = {}, onOpen, onAdd, onRefresh, empty }: {
  data: Product[]; header?: React.ReactElement | null; kafe?: boolean; kafeOchiq?: Record<number, boolean>;
  onOpen: (p: Product) => void; onAdd: (p: Product) => void; onRefresh?: () => Promise<void> | void; empty?: string;
}) {
  const [yangilanmoqda, setYangilanmoqda] = useState(false);
  const juft: (Product | null)[] = data.length % 2 === 1 ? [...data, null] : data;
  return (
    <FlatList
      data={juft}
      keyExtractor={(p, i) => (p ? String(p.id) : `bosh${i}`)}
      numColumns={2}
      ListHeaderComponent={header}
      columnWrapperStyle={s.qator}
      contentContainerStyle={s.royxat}
      ListEmptyComponent={<Text style={s.bosh}>{empty || "Hech narsa topilmadi."}</Text>}
      refreshControl={onRefresh ? (
        <RefreshControl refreshing={yangilanmoqda} tintColor={colors.brand}
          onRefresh={async () => { setYangilanmoqda(true); await onRefresh(); setYangilanmoqda(false); }} />
      ) : undefined}
      renderItem={({ item: p }) =>
        p ? <Card p={p} kafe={kafe} kafeOchiq={kafeOchiq[p.store_id] !== false} onOpen={() => onOpen(p)} onAdd={() => onAdd(p)} />
          : <View style={{ flex: 1 }} />}
    />
  );
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return <View style={s.toast}><Text style={s.toastText}>{text}</Text></View>;
}

const s = StyleSheet.create({
  qator: { gap: spacing.md, paddingHorizontal: spacing.lg },
  royxat: { gap: spacing.md, paddingBottom: spacing.xxl },
  bosh: { textAlign: "center", color: colors.textMuted, marginTop: 40 },
  card: { flex: 1, backgroundColor: colors.bg, borderRadius: radius.lg, overflow: "hidden", ...border.hair },
  imgWrap: { position: "relative", aspectRatio: 1, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
  img: { width: "100%", height: "100%" },
  noImg: { fontSize: 40, opacity: 0.5 },
  saleTag: { position: "absolute", left: 8, top: 8, backgroundColor: colors.sale, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.xs },
  saleText: { color: "#fff", fontSize: font.tiny, fontWeight: "900" },
  over: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(255,255,255,0.7)", alignItems: "center", justifyContent: "center" },
  pill: { backgroundColor: colors.text, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill },
  pillText: { fontWeight: "800", color: "#fff", fontSize: font.small },
  taymer: { position: "absolute", left: 8, bottom: 8, right: 8 },
  info: { padding: 10, gap: 3 },
  store: { fontSize: font.tiny, color: colors.textFaint, fontWeight: "600" },
  name: { fontSize: font.body, fontWeight: "700", color: colors.text, minHeight: 36 },
  meta: { fontSize: font.tiny, color: colors.textMuted },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 4, marginTop: 2 },
  price: { fontSize: font.h2, fontWeight: "900", color: colors.text },
  som: { fontSize: font.small, color: colors.textMuted },
  old: { fontSize: font.small, color: colors.textFaint, textDecorationLine: "line-through" },
  addBtn: { marginTop: 6, height: 40, borderRadius: radius.sm, backgroundColor: colors.brand, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  addText: { color: "#fff", fontWeight: "800", fontSize: font.small },
  blok: { marginTop: 6, minHeight: 40, borderRadius: radius.sm, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  blokText: { color: colors.textMuted, fontWeight: "700", fontSize: font.tiny, textAlign: "center" },
  toast: { position: "absolute", left: spacing.lg, right: spacing.lg, bottom: 16, backgroundColor: colors.text, borderRadius: radius.md, padding: 12 },
  toastText: { color: "#fff", fontWeight: "700", textAlign: "center" },
});
