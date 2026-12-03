/**
 * Katalog (mehmon rejimida ochiladi): tepada Pro magazinlar (chapdan-o'ngga), qidiruv,
 * kategoriya filtrlari, narx saralash. Kafe taomlari bu yerda emas — «Taomlar» tabida.
 * Backend: GET /api/products, GET /api/stores.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, TextInput, Image, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api";
import { colors, radius, spacing, font, tracking, border } from "../theme";
import { SkeletonCatalog } from "../ui/Skeleton";
import { Press } from "../ui/Press";
import { Product, StoreLite, toliqUrl } from "../types";
import { useCart } from "../cart/CartContext";
import { ProductGrid, SortTartib, saralash, Toast } from "../ui/ProductGrid";

const HAMMASI = "__hammasi__";

export default function CatalogScreen({ navigation }: any) {
  const { add, count } = useCart();
  const [all, setAll] = useState<Product[]>([]);
  const [stores, setStores] = useState<StoreLite[]>([]);
  const [q, setQ] = useState("");
  const [kat, setKat] = useState(HAMMASI);
  const [tartib, setTartib] = useState<SortTartib>("none");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const [p, st] = await Promise.all([api<Product[]>("/api/products"), api<StoreLite[]>("/api/stores")]);
    setAll(p.ok && Array.isArray(p.data) ? p.data : []);
    setStores(st.ok && Array.isArray(st.data) ? st.data : []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const kafeIds = useMemo(() => new Set(stores.filter((s) => s.turi === "kafe").map((s) => s.id)), [stores]);
  const proStores = useMemo(() => stores.filter((s) => s.turi !== "kafe" && s.tarif_turi === "pro"), [stores]);
  const tovarlar = useMemo(() => all.filter((p) => !kafeIds.has(p.store_id)), [all, kafeIds]);
  const kategoriyalar = useMemo(
    () => Array.from(new Set(tovarlar.map((p) => p.kategoriya).filter(Boolean) as string[])), [tovarlar]);

  const list = saralash(
    tovarlar.filter((p) => (!q || p.nomi.toLowerCase().includes(q.toLowerCase())) && (kat === HAMMASI || p.kategoriya === kat)),
    tartib);

  function qoshildi(p: Product) {
    add(p, null, null);
    setToast(`${p.nomi} — savatga qo'shildi`);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 1800);
  }

  const header = (
    <View>
      {proStores.length > 0 && (
        <View>
          <Text style={s.section}>Pro magazinlar</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.storeRow}>
            {proStores.map((st) => (
              <Press key={st.id} style={s.storeItem} onPress={() => navigation.navigate("Store", { storeId: st.id })}>
                <View style={s.storeImg}>
                  {st.logo ? <Image source={{ uri: toliqUrl(st.logo)! }} style={s.storeImgIn} /> : <Text style={{ fontSize: 28 }}>🏪</Text>}
                </View>
                <Text style={s.storeName} numberOfLines={1}>{st.nomi}</Text>
              </Press>
            ))}
          </ScrollView>
        </View>
      )}
      <View style={s.searchWrap}>
        <Ionicons name="search" size={18} color={colors.textFaint} />
        <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Mahsulot qidirish" placeholderTextColor={colors.textFaint} />
        <TouchableOpacity onPress={() => setTartib((t) => (t === "none" ? "asc" : t === "asc" ? "desc" : "none"))} hitSlop={8}>
          <Text style={[s.sortText, tartib !== "none" && { color: colors.brand }]}>
            {tartib === "asc" ? "Narx ↑" : tartib === "desc" ? "Narx ↓" : "Narx ⇅"}
          </Text>
        </TouchableOpacity>
      </View>
      <View style={s.chipHost}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipWrap}>
          {[HAMMASI, ...kategoriyalar].map((k) => (
            <TouchableOpacity key={k} onPress={() => setKat(k)} style={[s.chip, kat === k && s.chipOn]}>
              <Text style={[s.chipText, kat === k && s.chipTextOn]}>{k === HAMMASI ? "Hammasi" : k}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </View>
  );

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.logo}>ARZON</Text>
        <TouchableOpacity style={s.cartBtn} onPress={() => navigation.navigate("Savat")}>
          <Ionicons name="bag-outline" size={22} color={colors.brand} />
          {count > 0 && <View style={s.badge}><Text style={s.badgeText}>{count}</Text></View>}
        </TouchableOpacity>
      </View>
      {loading ? <SkeletonCatalog /> : (
        <ProductGrid data={list} header={header} onRefresh={load} onAdd={qoshildi}
          onOpen={(p) => navigation.navigate("Product", { product: p })} empty="Mahsulot topilmadi." />
      )}
      <Toast text={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, backgroundColor: colors.bg },
  logo: { fontSize: font.h1, fontWeight: "900", color: colors.brand, letterSpacing: tracking.wide },
  cartBtn: { width: 44, height: 44, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandSoft },
  badge: { position: "absolute", top: 1, right: 1, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: colors.sale, alignItems: "center", justifyContent: "center", paddingHorizontal: 5, borderWidth: 2, borderColor: colors.bg },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  section: { fontSize: font.h3, fontWeight: "800", color: colors.text, marginHorizontal: spacing.lg, marginTop: spacing.md },
  storeRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 14 },
  storeItem: { width: 76, alignItems: "center" },
  storeImg: { width: 72, height: 72, borderRadius: radius.lg, backgroundColor: colors.secondaryBg, overflow: "hidden", alignItems: "center", justifyContent: "center", ...border.hair },
  storeImgIn: { width: 72, height: 72 },
  storeName: { marginTop: 6, fontSize: font.tiny, fontWeight: "700", color: colors.text },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: spacing.lg, backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: 16, height: 46, ...border.hair },
  search: { flex: 1, color: colors.text, fontSize: font.body, padding: 0 },
  sortText: { color: colors.textMuted, fontWeight: "800", fontSize: font.small },
  chipHost: { height: 52, flexGrow: 0, flexShrink: 0 },
  chipWrap: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 8, alignItems: "center" },
  chip: { height: 34, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.bg, ...border.hair },
  chipOn: { backgroundColor: colors.text },
  chipText: { color: colors.textMuted, fontWeight: "700", fontSize: font.small },
  chipTextOn: { color: "#fff" },
});
