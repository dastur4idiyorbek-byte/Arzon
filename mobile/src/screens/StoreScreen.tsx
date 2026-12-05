/**
 * Magazin / kafe sahifasi.
 *   Tepada — ma'lumot kartochkasi: chapda do'kon rasmi (burchagida dumaloq logotip),
 *   o'ngda nom, egasi, ish vaqti, manzil (bosilsa xarita), telefon (bosilsa qo'ng'iroq).
 *   Kafe bo'lsa — Ochiq/Yopiq va tayyorlanish vaqti.
 *   Pastda — faqat shu do'kon tovarlari; sahifa surilgan sari chiqib kelaveradi.
 * Backend: GET /api/stores/{id}, GET /api/stores (koordinatalar), GET /api/products.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, StyleSheet, TouchableOpacity, ScrollView, useWindowDimensions } from "react-native";
import { Text } from "../ui/Matn";
import { Ionicons } from "../ui/Ikonka";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../api";
import { colors, radius, spacing, font, tracking, border, shadow } from "../theme";
import { SkeletonCatalog } from "../ui/Skeleton";
import { Product, StoreDetail, StoreLite } from "../types";
import { useCart } from "../cart/CartContext";
import { ProductGrid, Toast } from "../ui/ProductGrid";
import { DokonLogotip, DokonKarusel } from "../ui/StoreLogo";
import { googleMapsUrl, openUrl, callPhone } from "../maps";

const HAMMASI = "__hammasi__";

type Ikon = React.ComponentProps<typeof Ionicons>["name"];

/** O'ng ustundagi bitta ma'lumot qatori: kichik ikonka + matn (bosiladigan bo'lishi mumkin). */
function Qator({ icon, children, onPress, link, k = 1 }: {
  icon: Ikon; children: React.ReactNode; onPress?: () => void; link?: string; /** ekran o'lchami koeffitsienti */ k?: number;
}) {
  const ikon = Math.round(22 * k);
  const ichi = (
    <View style={[s.qator, { gap: 8 * k }]}>
      <View style={[s.qatorIkon, { width: ikon, height: ikon, borderRadius: ikon / 3 }]}>
        <Ionicons name={icon} size={Math.round(13 * k)} color={colors.textMuted} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.qatorText, { fontSize: (font.small + 1) * k, lineHeight: 18 * k }]}>{children}</Text>
        {!!link && <Text style={[s.link, { fontSize: font.tiny * k }]}>{link}</Text>}
      </View>
    </View>
  );
  return onPress ? <TouchableOpacity onPress={onPress} activeOpacity={0.6}>{ichi}</TouchableOpacity> : ichi;
}

function Yorliq({ text, tone, icon }: { text: string; tone: "ok" | "bad" | "warn"; icon?: Ikon }) {
  const rang = { ok: [colors.storeSoft, colors.store], bad: [colors.saleSoft, colors.sale],
    warn: [colors.goldSoft, colors.warn] }[tone];
  return (
    <View style={[s.yorliq, { backgroundColor: rang[0] }]}>
      {icon && <Ionicons name={icon} size={11} color={rang[1]} />}
      <Text style={[s.yorliqText, { color: rang[1] }]}>{text}</Text>
    </View>
  );
}

export default function StoreScreen({ route, navigation }: any) {
  const storeId: number = route.params?.storeId;
  const { add, count } = useCart();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [store, setStore] = useState<(StoreDetail & Partial<StoreLite>) | null>(null);
  const [items, setItems] = useState<Product[]>([]);
  const [kat, setKat] = useState(HAMMASI);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const [d, l, p] = await Promise.all([
      api<StoreDetail>(`/api/stores/${storeId}`), api<StoreLite[]>("/api/stores"), api<Product[]>("/api/products"),
    ]);
    const lite = (l.ok && Array.isArray(l.data) ? l.data : []).find((x) => x.id === storeId);
    if (d.ok && d.data) setStore({ ...lite, ...d.data });
    setItems((p.ok && Array.isArray(p.data) ? p.data : []).filter((x) => x.store_id === storeId));
    setLoading(false);
  }, [storeId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const kategoriyalar = useMemo(
    () => Array.from(new Set(items.map((p) => p.kategoriya).filter(Boolean) as string[])), [items]);
  const korinadi = kat === HAMMASI ? items : items.filter((p) => p.kategoriya === kat);

  function qoshildi(p: Product) {
    add(p, null, null);
    setToast(`${p.nomi} — savatga qo'shildi`);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 1800);
  }

  const kafe = store?.turi === "kafe";
  const topBar = (
    <View style={[s.topBar, { paddingTop: insets.top + spacing.sm }]}>
      <TouchableOpacity style={s.doiraBtn} onPress={() => navigation.goBack()} hitSlop={6}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </TouchableOpacity>
      <Text style={s.topTitle} numberOfLines={1}>{kafe ? "Oshxona" : "Magazin"}</Text>
      <TouchableOpacity style={s.doiraBtn} onPress={() => navigation.navigate("Savat")} hitSlop={6}>
        <Ionicons name="bag-outline" size={20} color={colors.brand} />
        {count > 0 && <View style={s.badge}><Text style={s.badgeText}>{count}</Text></View>}
      </TouchableOpacity>
    </View>
  );

  if (loading) return <View style={s.container}>{topBar}<SkeletonCatalog /></View>;
  if (!store) return (
    <View style={s.container}>{topBar}
      <View style={s.yoq}>
        <Ionicons name="storefront-outline" size={44} color={colors.textFaint} />
        <Text style={s.yoqText}>Do'kon topilmadi.</Text>
      </View>
    </View>
  );

  const xarita = googleMapsUrl(store.lokatsiya_lat, store.lokatsiya_lng, store.manzil);
  // Hammasi ekran eniga moslashadi: telefonda ixcham, planshetda rasm ham, matn ham kattaroq.
  // k — matn/ikonka koeffitsienti (telefon ≈ 1, planshet ≈ 1.3–1.5).
  const k = Math.min(1.5, Math.max(1, width / 420));
  const rasm = Math.round(Math.min(400, Math.max(120, width * 0.38)));
  const logo = Math.round(rasm * 0.3);

  const header = (
    <View>
      <View style={s.kartochka}>
        <View style={s.yuqori}>
          <View style={{ width: rasm }}>
            <View style={{ width: rasm, height: rasm }}>
              <DokonKarusel rasmlar={store.rasmlar?.length ? store.rasmlar : [store.logo]} kafe={kafe} size={rasm} style={s.rasm} />
              <DokonLogotip uri={store.logotip} nomi={store.nomi} size={logo} halqa={3}
                style={[s.logo, { right: -logo / 4, bottom: -logo / 4 }]} />
            </View>
            <Text style={[s.nom, { marginTop: logo / 4 + spacing.sm, fontSize: 22 * k, lineHeight: 26 * k }]} numberOfLines={3}>{store.nomi}</Text>
            {(kafe || store.sotish_toxtatilgan) && (
              <View style={s.yorliqlar}>
                {kafe && <Yorliq text={store.ochiq === false ? "Yopiq" : "Ochiq"} tone={store.ochiq === false ? "bad" : "ok"} icon="ellipse" />}
                {store.sotish_toxtatilgan && <Yorliq text="Sotish to'xtatilgan" tone="warn" />}
              </View>
            )}
          </View>
          <View style={[s.malumot, { gap: 9 * k }]}>
            {!!store.boshqaruvchi_ismi && <Qator k={k} icon="person-outline">{store.boshqaruvchi_ismi}</Qator>}
            {!!store.ish_vaqti && <Qator k={k} icon="time-outline">{store.ish_vaqti}</Qator>}
            {kafe && !!store.tayyorlanish_vaqti && <Qator k={k} icon="hourglass-outline">~{store.tayyorlanish_vaqti} daqiqada tayyor</Qator>}
            {!!store.manzil && (
              <Qator k={k} icon="location-outline" onPress={xarita ? () => openUrl(xarita) : undefined}
                link={xarita ? "Xaritada ochish" : undefined}>{store.manzil}</Qator>
            )}
            {!!store.tel && (
              <Qator k={k} icon="call-outline" onPress={() => callPhone(store.tel)} link="Qo'ng'iroq qilish">{store.tel}</Qator>
            )}
          </View>
        </View>
      </View>

      <View style={s.tovarBosh}>
        <Text style={s.sarlavha}>{kafe ? "Menyu" : "Tovarlar"}</Text>
        <View style={s.soniPill}><Text style={s.soniText}>{items.length}</Text></View>
      </View>
      {kategoriyalar.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipWrap} style={s.chipHost}>
          {[HAMMASI, ...kategoriyalar].map((k) => (
            <TouchableOpacity key={k} onPress={() => setKat(k)} style={[s.chip, kat === k && s.chipOn]}>
              <Text style={[s.chipText, kat === k && s.chipTextOn]}>{k === HAMMASI ? "Hammasi" : k}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );

  return (
    <View style={s.container}>
      {topBar}
      <ProductGrid data={korinadi} kafe={kafe} kafeOchiq={{ [storeId]: store.ochiq !== false }} header={header}
        onRefresh={load} onAdd={qoshildi} onOpen={(p) => navigation.navigate("Product", { product: p, kafe })}
        empty={kafe ? "Menyu hozircha bo'sh." : "Bu do'konda hozircha tovar yo'q."} />
      <Toast text={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  topBar: {
    flexDirection: "row", alignItems: "center", gap: spacing.md,
    paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, backgroundColor: colors.bgSoft,
  },
  doiraBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", ...border.hair, ...shadow.xs },
  topTitle: { flex: 1, textAlign: "center", fontSize: font.h3, fontWeight: "800", color: colors.text },
  badge: { position: "absolute", top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.sale, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, borderWidth: 2, borderColor: colors.bg },
  badgeText: { color: "#fff", fontSize: 9, fontWeight: "800" },

  yoq: { alignItems: "center", marginTop: 80, gap: spacing.md },
  yoqText: { color: colors.textMuted, fontWeight: "700" },

  kartochka: {
    marginHorizontal: spacing.lg, marginTop: spacing.sm, padding: spacing.lg,
    backgroundColor: colors.bg, borderRadius: 24, ...border.hair, ...shadow.md,
  },
  yuqori: { flexDirection: "row", gap: spacing.lg + 4 },
  rasm: { borderRadius: radius.xl, ...border.hair },
  logo: { position: "absolute" },
  malumot: { flex: 1, gap: 9, paddingTop: 2 },
  nom: { fontSize: 22, fontWeight: "900", color: colors.text, letterSpacing: tracking.h1, lineHeight: 26 },
  yorliqlar: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  yorliq: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 22, borderRadius: radius.pill },
  yorliqText: { fontSize: 10.5, fontWeight: "800" },
  qator: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  qatorIkon: { width: 22, height: 22, borderRadius: 7, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
  qatorText: { fontSize: font.small + 1, color: colors.text, fontWeight: "600", lineHeight: 18, paddingTop: 2 },
  link: { fontSize: font.tiny, color: colors.info, fontWeight: "800", marginTop: 1 },

  tovarBosh: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.sm },
  sarlavha: { fontSize: font.h2, fontWeight: "900", color: colors.text, letterSpacing: tracking.h2 },
  soniPill: { minWidth: 28, height: 24, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  soniText: { color: colors.brand, fontWeight: "900", fontSize: font.small },
  chipHost: { flexGrow: 0, flexShrink: 0 },
  chipWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: 8, alignItems: "center" },
  chip: { height: 34, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.bg, ...border.hair },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.textMuted, fontWeight: "700", fontSize: font.small },
  chipTextOn: { color: "#fff" },
});
