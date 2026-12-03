/**
 * 🍔 Taomlar tabi: Kafe/Oshxonalar + taom kategoriyalari + taomlar (porsiya, vaqt, stop-list).
 * Backend: GET /api/stores (turi=kafe), GET /api/products (kafe do'koni mahsulotlari).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, TextInput, Image, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { SkeletonCatalog } from "../ui/Skeleton";
import { Press } from "../ui/Press";
import { Product, StoreLite, TAOM_KATEGORIYALARI, toliqUrl } from "../types";
import { useCart } from "../cart/CartContext";
import { ProductGrid, Toast } from "../ui/ProductGrid";

const HAMMASI = "__hammasi__";

export default function MealsScreen({ navigation }: any) {
  const { add } = useCart();
  const [all, setAll] = useState<Product[]>([]);
  const [kafelar, setKafelar] = useState<StoreLite[]>([]);
  const [q, setQ] = useState("");
  const [kat, setKat] = useState(HAMMASI);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const [p, st] = await Promise.all([api<Product[]>("/api/products"), api<StoreLite[]>("/api/stores")]);
    const kafe = (st.ok && Array.isArray(st.data) ? st.data : []).filter((x) => x.turi === "kafe");
    const ids = new Set(kafe.map((x) => x.id));
    setKafelar(kafe);
    setAll((p.ok && Array.isArray(p.data) ? p.data : []).filter((x) => ids.has(x.store_id)));
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const ochiq = useMemo(() => Object.fromEntries(kafelar.map((k) => [k.id, k.ochiq !== false])), [kafelar]);
  const katlar = useMemo(() => {
    const extra = Array.from(new Set(all.map((p) => p.kategoriya).filter(Boolean) as string[]))
      .filter((k) => !TAOM_KATEGORIYALARI.includes(k));
    return [...TAOM_KATEGORIYALARI, ...extra];
  }, [all]);
  const list = all.filter((p) => (!q || p.nomi.toLowerCase().includes(q.toLowerCase())) && (kat === HAMMASI || p.kategoriya === kat));

  function qoshildi(p: Product) {
    add(p, null, null);
    setToast(`${p.nomi} — savatga qo'shildi`);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 1800);
  }

  const header = (
    <View>
      <Text style={s.section}>Kafe va oshxonalar</Text>
      {kafelar.length === 0 && !loading ? <Text style={s.muted}>Hozircha kafe yo'q.</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
        {kafelar.map((k) => (
          <Press key={k.id} style={s.item} onPress={() => navigation.navigate("Store", { storeId: k.id })}>
            <View style={s.img}>
              {k.logo ? <Image source={{ uri: toliqUrl(k.logo)! }} style={s.imgIn} /> : <Text style={{ fontSize: 28 }}>🍽️</Text>}
            </View>
            <Text style={s.name} numberOfLines={1}>{k.nomi}</Text>
            <Text style={[s.holat, { color: k.ochiq === false ? colors.sale : colors.store }]}>{k.ochiq === false ? "Yopiq" : "Ochiq"}</Text>
          </Press>
        ))}
      </ScrollView>
      <View style={s.searchWrap}>
        <Ionicons name="search" size={18} color={colors.textFaint} />
        <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Taom qidirish" placeholderTextColor={colors.textFaint} />
      </View>
      <View style={s.chipHost}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipWrap}>
          {[HAMMASI, ...katlar].map((k) => (
            <TouchableOpacity key={k} onPress={() => setKat(k)} style={[s.chip, kat === k && s.chipOn]}>
              <Text style={[s.chipText, kat === k && { color: "#fff" }]}>{k === HAMMASI ? "Hammasi" : k}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </View>
  );

  return (
    <View style={s.container}>
      <View style={s.top}><Text style={s.title}>🍔 Taomlar</Text></View>
      {loading ? <SkeletonCatalog /> : (
        <ProductGrid kafe data={list} header={header} kafeOchiq={ochiq} onRefresh={load} onAdd={qoshildi}
          onOpen={(p) => navigation.navigate("Product", { product: p, kafe: true })} empty="Taom topilmadi." />
      )}
      <Toast text={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  top: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, backgroundColor: colors.bg },
  title: { fontSize: font.h1, fontWeight: "900", color: colors.text },
  section: { fontSize: font.h3, fontWeight: "800", color: colors.text, marginHorizontal: spacing.lg, marginTop: spacing.md },
  muted: { color: colors.textMuted, marginHorizontal: spacing.lg, marginTop: 8 },
  row: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 14 },
  item: { width: 84, alignItems: "center" },
  img: { width: 76, height: 76, borderRadius: radius.lg, backgroundColor: colors.secondaryBg, overflow: "hidden", alignItems: "center", justifyContent: "center", ...border.hair },
  imgIn: { width: 76, height: 76 },
  name: { marginTop: 6, fontSize: font.tiny, fontWeight: "700", color: colors.text },
  holat: { fontSize: font.tiny, fontWeight: "800" },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: spacing.lg, backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: 16, height: 46, ...border.hair },
  search: { flex: 1, color: colors.text, fontSize: font.body, padding: 0 },
  chipHost: { height: 52, flexGrow: 0, flexShrink: 0 },
  chipWrap: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 8, alignItems: "center" },
  chip: { height: 34, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.bg, ...border.hair },
  chipOn: { backgroundColor: colors.text },
  chipText: { color: colors.textMuted, fontWeight: "700", fontSize: font.small },
});
