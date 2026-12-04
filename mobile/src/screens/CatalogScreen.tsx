/**
 * Katalog (mehmon rejimida ochiladi).
 *   1) Tepada — Pro magazinlar katalogi: chapdan-o'ngga suriladigan kartochkalar
 *      (do'kon rasmi + dumaloq logotip + nom). Bosilsa — o'sha magazin sahifasi ochiladi.
 *      Bu yerga faqat Pro obunadagi magazinlar chiqadi (backend /api/stores shunday beradi).
 *   2) Pastda — ilovadagi barcha magazinlarning tovarlari: qidiruv, kategoriya, narx saralash.
 * Kafe taomlari bu yerda emas — «Taomlar» tabida.
 * Backend: GET /api/products, GET /api/stores.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api";
import { colors, radius, spacing, font, tracking, border, shadow } from "../theme";
import { SkeletonCatalog } from "../ui/Skeleton";
import { Press } from "../ui/Press";
import { Product, StoreLite } from "../types";
import { useCart } from "../cart/CartContext";
import { ProductGrid, SortTartib, saralash, Toast } from "../ui/ProductGrid";
import { DokonLogotip, DokonRasmi } from "../ui/StoreLogo";

const HAMMASI = "__hammasi__";
const KARTA_ENI = 152;
const RASM_BOYI = 116;
const LOGO = 46;

/** Katalog tepasidagi bitta magazin kartochkasi. */
function MagazinKarta({ st, soni, onPress }: { st: StoreLite; soni: number; onPress: () => void }) {
  return (
    <Press style={s.karta} onPress={onPress} scale={0.95}>
      <DokonRasmi uri={st.logo} style={s.kartaRasm} />
      {st.sotish_toxtatilgan && (
        <View style={s.toxtagan}><Text style={s.toxtaganText}>To'xtatilgan</Text></View>
      )}
      <DokonLogotip uri={st.logotip} nomi={st.nomi} size={LOGO} style={s.kartaLogo} />
      <View style={s.kartaInfo}>
        <View style={s.nomQator}>
          <Text style={s.kartaNom} numberOfLines={1}>{st.nomi}</Text>
          <Ionicons name="checkmark-circle" size={14} color={colors.store} />
        </View>
        <Text style={s.kartaIzoh} numberOfLines={1}>
          {soni > 0 ? `${soni} ta tovar` : "Tez orada tovarlar"}
        </Text>
      </View>
    </Press>
  );
}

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
  const tovarSoni = useMemo(() => {
    const m: Record<number, number> = {};
    for (const p of tovarlar) m[p.store_id] = (m[p.store_id] || 0) + 1;
    return m;
  }, [tovarlar]);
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
        <View style={s.blok}>
          <View style={s.sarlavhaQator}>
            <View style={{ flex: 1 }}>
              <Text style={s.sarlavha}>Magazinlar</Text>
              <Text style={s.izoh}>Magazinni tanlang va ichidan xarid qiling</Text>
            </View>
            <View style={s.soniPill}><Text style={s.soniText}>{proStores.length}</Text></View>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.kartaQator}
            decelerationRate="fast" snapToInterval={KARTA_ENI + spacing.md} snapToAlignment="start">
            {proStores.map((st) => (
              <MagazinKarta key={st.id} st={st} soni={tovarSoni[st.id] || 0}
                onPress={() => navigation.navigate("Store", { storeId: st.id })} />
            ))}
          </ScrollView>
        </View>
      )}

      <View style={s.tovarBosh}>
        <View style={s.sarlavhaQator}>
          <View style={{ flex: 1 }}>
            <Text style={s.sarlavha}>Barcha tovarlar</Text>
            <Text style={s.izoh}>Hamma magazinlardan bir joyda</Text>
          </View>
          <TouchableOpacity style={[s.saralash, tartib !== "none" && s.saralashOn]} hitSlop={8}
            onPress={() => setTartib((t) => (t === "none" ? "asc" : t === "asc" ? "desc" : "none"))}>
            <Ionicons name="swap-vertical" size={14} color={tartib !== "none" ? "#fff" : colors.textMuted} />
            <Text style={[s.saralashText, tartib !== "none" && { color: "#fff" }]}>
              {tartib === "asc" ? "Arzon" : tartib === "desc" ? "Qimmat" : "Narx"}
            </Text>
          </TouchableOpacity>
        </View>
        <View style={s.searchWrap}>
          <Ionicons name="search" size={18} color={colors.textFaint} />
          <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Mahsulot qidirish"
            placeholderTextColor={colors.textFaint} returnKeyType="search" />
          {!!q && (
            <TouchableOpacity onPress={() => setQ("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textFaint} />
            </TouchableOpacity>
          )}
        </View>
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
        <View>
          <Text style={s.logo}>ARZON</Text>
          <Text style={s.shior}>Katalog</Text>
        </View>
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
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md, backgroundColor: colors.bg,
    borderBottomWidth: 1, borderBottomColor: colors.lineSoft,
  },
  logo: { fontSize: font.h1, fontWeight: "900", color: colors.brand, letterSpacing: tracking.wide },
  shior: { fontSize: font.tiny, fontWeight: "700", color: colors.textFaint, letterSpacing: 1.2, textTransform: "uppercase", marginTop: -2 },
  cartBtn: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandSoft },
  badge: { position: "absolute", top: 1, right: 1, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: colors.sale, alignItems: "center", justifyContent: "center", paddingHorizontal: 5, borderWidth: 2, borderColor: colors.bg },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },

  blok: { backgroundColor: colors.bg, paddingTop: spacing.lg, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, ...shadow.sm },
  sarlavhaQator: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg },
  sarlavha: { fontSize: font.h2, fontWeight: "900", color: colors.text, letterSpacing: tracking.h2 },
  izoh: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  soniPill: { minWidth: 32, height: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.storeSoft, alignItems: "center", justifyContent: "center" },
  soniText: { color: colors.store, fontWeight: "900", fontSize: font.small },

  kartaQator: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  karta: { width: KARTA_ENI, backgroundColor: colors.bg, borderRadius: radius.xl, ...border.hair, ...shadow.md },
  kartaRasm: { width: KARTA_ENI - 2, height: RASM_BOYI, borderTopLeftRadius: radius.xl - 1, borderTopRightRadius: radius.xl - 1 },
  kartaLogo: { position: "absolute", left: 10, top: RASM_BOYI - LOGO / 2 },
  toxtagan: { position: "absolute", top: 8, right: 8, backgroundColor: "rgba(15,17,21,0.72)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  toxtaganText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  kartaInfo: { paddingHorizontal: 12, paddingTop: LOGO / 2 + 6, paddingBottom: 12, gap: 2 },
  nomQator: { flexDirection: "row", alignItems: "center", gap: 4 },
  kartaNom: { flexShrink: 1, fontSize: font.body, fontWeight: "800", color: colors.text },
  kartaIzoh: { fontSize: font.tiny, color: colors.textMuted, fontWeight: "600" },

  tovarBosh: { paddingTop: spacing.xl, gap: spacing.md },
  saralash: { flexDirection: "row", alignItems: "center", gap: 4, height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.bg, ...border.hair },
  saralashOn: { backgroundColor: colors.text, borderColor: colors.text },
  saralashText: { color: colors.textMuted, fontWeight: "800", fontSize: font.small },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: spacing.lg, backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: 16, height: 48, ...border.hair, ...shadow.xs },
  search: { flex: 1, color: colors.text, fontSize: font.body, padding: 0 },
  chipHost: { height: 56, flexGrow: 0, flexShrink: 0 },
  chipWrap: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 8, alignItems: "center" },
  chip: { height: 34, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.bg, ...border.hair },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.textMuted, fontWeight: "700", fontSize: font.small },
  chipTextOn: { color: "#fff" },
});
