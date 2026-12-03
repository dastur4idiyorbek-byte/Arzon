/**
 * Magazin / kafe sahifasi: chapda 1:1 rasm, o'ngda nom, boshqaruvchi, manzil (+xarita), telefon (+tel:),
 * ish vaqti; kafe bo'lsa Ochiq/Yopiq va tayyorlanish vaqti. Pastda faqat shu do'kon mahsulotlari.
 * Backend: GET /api/stores/{id}, GET /api/stores (koordinatalar), GET /api/products.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, Image, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { SkeletonCatalog } from "../ui/Skeleton";
import { Product, StoreDetail, StoreLite, toliqUrl } from "../types";
import { useCart } from "../cart/CartContext";
import { ProductGrid, Toast } from "../ui/ProductGrid";
import { Badge } from "../ui/Form";
import { googleMapsUrl, openUrl, callPhone } from "../maps";

export default function StoreScreen({ route, navigation }: any) {
  const storeId: number = route.params?.storeId;
  const { add } = useCart();
  const [store, setStore] = useState<(StoreDetail & Partial<StoreLite>) | null>(null);
  const [items, setItems] = useState<Product[]>([]);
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

  function qoshildi(p: Product) {
    add(p, null, null);
    setToast(`${p.nomi} — savatga qo'shildi`);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 1800);
  }

  if (loading) return <View style={s.container}><SkeletonCatalog /></View>;
  if (!store) return <View style={s.container}><Text style={s.bosh}>Do'kon topilmadi.</Text></View>;

  const kafe = store.turi === "kafe";
  const xarita = googleMapsUrl(store.lokatsiya_lat, store.lokatsiya_lng, store.manzil);

  const header = (
    <View style={s.head}>
      <View style={s.img}>
        {store.logo ? <Image source={{ uri: toliqUrl(store.logo)! }} style={s.imgIn} /> : <Text style={{ fontSize: 44 }}>{kafe ? "🍽️" : "🏪"}</Text>}
      </View>
      <View style={s.info}>
        <Text style={s.nom}>{store.nomi}</Text>
        {kafe && <Badge text={store.ochiq === false ? "● Yopiq" : "● Ochiq"} tone={store.ochiq === false ? "bad" : "ok"} />}
        {store.sotish_toxtatilgan && <Badge text="Hozircha sotish to'xtatilgan" tone="warn" />}
        {!!store.boshqaruvchi_ismi && <Text style={s.row}>👤 {store.boshqaruvchi_ismi}</Text>}
        {!!store.manzil && (
          <TouchableOpacity disabled={!xarita} onPress={() => openUrl(xarita)}>
            <Text style={s.row}>📍 {store.manzil}{xarita ? <Text style={s.link}>  Xaritada</Text> : null}</Text>
          </TouchableOpacity>
        )}
        {!!store.tel && (
          <TouchableOpacity onPress={() => callPhone(store.tel)}>
            <Text style={s.row}>📞 <Text style={s.link}>{store.tel}</Text></Text>
          </TouchableOpacity>
        )}
        {!!store.ish_vaqti && <Text style={s.row}>🕘 {store.ish_vaqti}</Text>}
        {kafe && !!store.tayyorlanish_vaqti && <Text style={s.row}>⏱ Tayyorlanish: ~{store.tayyorlanish_vaqti} daq</Text>}
      </View>
    </View>
  );

  return (
    <View style={s.container}>
      <TouchableOpacity style={s.back} onPress={() => navigation.goBack()}>
        <Ionicons name="chevron-back" size={22} color={colors.text} /><Text style={s.backText}>Orqaga</Text>
      </TouchableOpacity>
      <ProductGrid data={items} kafe={kafe} kafeOchiq={{ [storeId]: store.ochiq !== false }} header={header}
        onRefresh={load} onAdd={qoshildi} onOpen={(p) => navigation.navigate("Product", { product: p, kafe })}
        empty="Bu do'konda hozircha tovar yo'q." />
      <Toast text={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  bosh: { textAlign: "center", color: colors.textMuted, marginTop: 60 },
  back: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.md, paddingTop: 48, paddingBottom: 6, backgroundColor: colors.bg },
  backText: { fontWeight: "700", color: colors.text },
  head: { flexDirection: "row", gap: spacing.md, padding: spacing.lg, backgroundColor: colors.bg, marginBottom: spacing.md },
  img: { width: 120, height: 120, borderRadius: radius.lg, backgroundColor: colors.secondaryBg, overflow: "hidden", alignItems: "center", justifyContent: "center", ...border.hair },
  imgIn: { width: 120, height: 120 },
  info: { flex: 1, gap: 4 },
  nom: { fontSize: font.h2, fontWeight: "900", color: colors.text },
  row: { fontSize: font.small, color: colors.textMuted },
  link: { color: colors.info, fontWeight: "700" },
});
