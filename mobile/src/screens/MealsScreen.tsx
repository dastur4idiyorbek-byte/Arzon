/**
 * 🍽 Taomlar tabi = OSHXONALAR KATALOGI.
 *   Mijoz avval oshxonalarni ko'radi (2 ustunli to'r: katta kvadrat rasm + burchagida dumaloq
 *   logotip + oshxona o'zi qo'ygan nom), birini tanlaydi va taomlarni uning ichidan oladi
 *   (StoreScreen — menyu, kategoriyalar, savatga qo'shish).
 *   Ochiq oshxonalar tepada; yopiqlari pastda va xiraroq, lekin menyusini ko'rish mumkin.
 * Backend: GET /api/stores (turi=kafe), GET /api/products (taomlar soni uchun).
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, StyleSheet, TextInput, TouchableOpacity, FlatList, RefreshControl } from "react-native";
import { Text } from "../ui/Matn";
import { Ionicons } from "../ui/Ikonka";
import { api } from "../api";
import { colors, radius, spacing, font, tracking, border, shadow } from "../theme";
import { SkeletonCatalog } from "../ui/Skeleton";
import { Press } from "../ui/Press";
import { Product, StoreLite } from "../types";
import { useCart } from "../cart/CartContext";
import { DokonLogotip, DokonRasmi } from "../ui/StoreLogo";
import { useAuth } from "../auth/AuthContext";

const LOGO = 44;

function OshxonaKarta({ k, soni, onPress }: { k: StoreLite; soni: number; onPress: () => void }) {
  const yopiq = k.ochiq === false;
  return (
    <Press style={s.karta} onPress={onPress}>
      <View style={s.rasmJoy}>
        <DokonRasmi uri={k.logo} kafe ikonka={40} style={[StyleSheet.absoluteFill, s.rasm]} />
        {yopiq && <View style={s.xira}><View style={s.yopiqPill}><Text style={s.yopiqText}>Hozir yopiq</Text></View></View>}
        {!yopiq && !!k.tayyorlanish_vaqti && (
          <View style={s.vaqt}>
            <Ionicons name="time-outline" size={11} color={colors.text} />
            <Text style={s.vaqtText}>~{k.tayyorlanish_vaqti} daq</Text>
          </View>
        )}
      </View>
      <View style={s.info}>
        <DokonLogotip uri={k.logotip} nomi={k.nomi} size={LOGO} style={s.logo} />
        <Text style={s.nom} numberOfLines={2}>{k.nomi}</Text>
        <View style={s.pastQator}>
          <View style={[s.nuqta, { backgroundColor: yopiq ? colors.sale : colors.store }]} />
          <Text style={[s.holat, { color: yopiq ? colors.sale : colors.store }]}>{yopiq ? "Yopiq" : "Ochiq"}</Text>
          <Text style={s.soni} numberOfLines={1}>· {soni > 0 ? `${soni} ta taom` : "menyu tez orada"}</Text>
        </View>
      </View>
    </Press>
  );
}

export default function MealsScreen({ navigation }: any) {
  const { user } = useAuth();
  // Oshxona ochish taklifi: do'koni bo'lmaganlarga ro'yxat oxirida.
  const taklif = !user?.obunalar?.length && (
    <TouchableOpacity style={s.taklif} activeOpacity={0.85}
      onPress={() => navigation.navigate(user ? "BecomeSeller" : "Login")}>
      <View style={s.taklifIkon}><Ionicons name="restaurant" size={22} color={colors.store} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.taklifNom}>Oshxonangiz bormi?</Text>
        <Text style={s.taklifIzoh}>Pro obuna bilan taomlaringizni ARZON'da soting</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.store} />
    </TouchableOpacity>
  );
  const { count } = useCart();
  const [kafelar, setKafelar] = useState<StoreLite[]>([]);
  const [taomSoni, setTaomSoni] = useState<Record<number, number>>({});
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [yangilanmoqda, setYangilanmoqda] = useState(false);

  const load = useCallback(async () => {
    const [p, st] = await Promise.all([api<Product[]>("/api/products"), api<StoreLite[]>("/api/stores")]);
    const kafe = (st.ok && Array.isArray(st.data) ? st.data : []).filter((x) => x.turi === "kafe");
    const m: Record<number, number> = {};
    for (const x of p.ok && Array.isArray(p.data) ? p.data : []) m[x.store_id] = (m[x.store_id] || 0) + 1;
    setKafelar(kafe);
    setTaomSoni(m);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  // Ochiqlari tepada; tartib barqaror (sort JS'da barqaror).
  const royxat = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return kafelar
      .filter((k) => !qq || k.nomi.toLowerCase().includes(qq))
      .sort((a, b) => Number(a.ochiq === false) - Number(b.ochiq === false));
  }, [kafelar, q]);
  const ochiqSoni = kafelar.filter((k) => k.ochiq !== false).length;
  const juft: (StoreLite | null)[] = royxat.length % 2 === 1 ? [...royxat, null] : royxat;

  const header = (
    <View style={s.bosh}>
      <View style={s.sarlavhaQator}>
        <View style={{ flex: 1 }}>
          <Text style={s.sarlavha}>Oshxonalar</Text>
          <Text style={s.izoh}>Tanlang va menyudan buyurtma bering</Text>
        </View>
        {kafelar.length > 0 && (
          <View style={s.soniPill}><Text style={s.soniPillText}>{ochiqSoni} ochiq</Text></View>
        )}
      </View>
      <View style={s.searchWrap}>
        <Ionicons name="search" size={18} color={colors.textFaint} />
        <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Oshxona qidirish"
          placeholderTextColor={colors.textFaint} returnKeyType="search" />
        {!!q && (
          <TouchableOpacity onPress={() => setQ("")} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.textFaint} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  return (
    <View style={s.container}>
      <View style={s.top}>
        <View>
          <Text style={s.logoText}>ARZON</Text>
          <Text style={s.shior}>Taomlar</Text>
        </View>
        <TouchableOpacity style={s.cartBtn} onPress={() => navigation.navigate("Savat")}>
          <Ionicons name="bag-outline" size={22} color={colors.brand} />
          {count > 0 && <View style={s.badge}><Text style={s.badgeText}>{count}</Text></View>}
        </TouchableOpacity>
      </View>
      {loading ? <SkeletonCatalog /> : (
        <FlatList
          data={juft}
          keyExtractor={(k, i) => (k ? String(k.id) : `bosh${i}`)}
          numColumns={2}
          ListHeaderComponent={header}
          ListFooterComponent={taklif || null}
          columnWrapperStyle={s.qator}
          contentContainerStyle={s.royxat}
          ListEmptyComponent={
            <View style={s.yoq}>
              <Ionicons name="restaurant-outline" size={40} color={colors.textFaint} />
              <Text style={s.yoqText}>{q ? "Oshxona topilmadi." : "Hozircha oshxona yo'q."}</Text>
            </View>
          }
          refreshControl={
            <RefreshControl refreshing={yangilanmoqda} tintColor={colors.brand}
              onRefresh={async () => { setYangilanmoqda(true); await load(); setYangilanmoqda(false); }} />
          }
          renderItem={({ item: k }) =>
            k ? <OshxonaKarta k={k} soni={taomSoni[k.id] || 0} onPress={() => navigation.navigate("Store", { storeId: k.id })} />
              : <View style={{ flex: 1 }} />}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  taklif: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.md, borderRadius: 18, backgroundColor: colors.storeSoft },
  taklifIkon: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  taklifNom: { fontWeight: "900", color: colors.text, fontSize: font.body },
  taklifIzoh: { color: colors.textMuted, fontSize: font.small, marginTop: 1 },
  container: { flex: 1, backgroundColor: colors.bgSoft },
  top: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md, backgroundColor: colors.bg,
    borderBottomWidth: 1, borderBottomColor: colors.lineSoft,
  },
  logoText: { fontSize: font.h1, fontWeight: "900", color: colors.brand, letterSpacing: tracking.wide },
  shior: { fontSize: font.tiny, fontWeight: "700", color: colors.textFaint, letterSpacing: 1.2, textTransform: "uppercase", marginTop: -2 },
  cartBtn: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandSoft },
  badge: { position: "absolute", top: 1, right: 1, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: colors.sale, alignItems: "center", justifyContent: "center", paddingHorizontal: 5, borderWidth: 2, borderColor: colors.bg },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },

  bosh: { paddingTop: spacing.lg, paddingBottom: spacing.xs, gap: spacing.md },
  sarlavhaQator: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg },
  sarlavha: { fontSize: font.h2, fontWeight: "900", color: colors.text, letterSpacing: tracking.h2 },
  izoh: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  soniPill: { height: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.storeSoft, alignItems: "center", justifyContent: "center" },
  soniPillText: { color: colors.store, fontWeight: "900", fontSize: font.small },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: spacing.lg, backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: 16, height: 48, ...border.hair, ...shadow.xs },
  search: { flex: 1, color: colors.text, fontSize: font.body, padding: 0 },

  qator: { gap: spacing.md, paddingHorizontal: spacing.lg },
  royxat: { gap: spacing.md, paddingBottom: spacing.xxl },
  yoq: { alignItems: "center", marginTop: 48, gap: spacing.md },
  yoqText: { color: colors.textMuted, fontWeight: "700" },

  karta: { flex: 1, backgroundColor: colors.bg, borderRadius: radius.xl, ...border.hair, ...shadow.sm },
  rasmJoy: { aspectRatio: 1, borderTopLeftRadius: radius.xl - 1, borderTopRightRadius: radius.xl - 1, overflow: "hidden" },
  rasm: { width: "100%", height: "100%" },
  xira: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(255,255,255,0.55)", alignItems: "center", justifyContent: "center" },
  yopiqPill: { backgroundColor: colors.text, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill },
  yopiqText: { color: "#fff", fontWeight: "800", fontSize: font.tiny },
  vaqt: { position: "absolute", top: 8, right: 8, flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "rgba(255,255,255,0.92)", paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill },
  vaqtText: { fontSize: 10.5, fontWeight: "800", color: colors.text },
  logo: { position: "absolute", left: 10, top: -LOGO / 2 },
  info: { paddingHorizontal: 12, paddingTop: LOGO / 2 + 6, paddingBottom: 12, gap: 4 },
  nom: { fontSize: font.body + 1, lineHeight: 19, fontWeight: "900", color: colors.text, letterSpacing: tracking.h2 },
  pastQator: { flexDirection: "row", alignItems: "center", gap: 4 },
  nuqta: { width: 7, height: 7, borderRadius: 4 },
  holat: { fontSize: font.tiny, fontWeight: "800" },
  soni: { flexShrink: 1, fontSize: font.tiny, color: colors.textMuted, fontWeight: "600" },
});
