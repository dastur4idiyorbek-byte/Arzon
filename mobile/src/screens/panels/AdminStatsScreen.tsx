/**
 * Do'kon admini — statistika.
 * Backend'da alohida statistika endpointi yo'q, shuning uchun
 * GET /api/admin/stores/{id}/orders va /products javoblaridan hisoblanadi.
 */
import React, { useCallback, useMemo, useState } from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../../ui/Matn";
import { useFocusEffect } from "@react-navigation/native";
import { api, money } from "../../api";
import { colors, font } from "../../theme";
import { Screen, Loader, Card, Field } from "./PanelUI";

export default function AdminStatsScreen({ route }: any) {
  const { storeId } = route.params;
  const [orders, setOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [o, p] = await Promise.all([
      api<any[]>(`/api/admin/stores/${storeId}/orders`),
      api<any[]>(`/api/admin/stores/${storeId}/products`),
    ]);
    setOrders(o.ok && Array.isArray(o.data) ? o.data : []);
    setProducts(p.ok && Array.isArray(p.data) ? p.data : []);
    setLoading(false);
  }, [storeId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const st = useMemo(() => {
    const tasdiqlangan = orders.filter((o) => o.tolov_holati === "tasdiqlandi" && o.holat !== "bekor_qilindi");
    const topshirilgan = orders.filter((o) => o.holat === "topshirildi");
    const tushum = topshirilgan.reduce((a, o) => a + Number(o.jami_narx || 0), 0);
    const kutilayotgan = tasdiqlangan
      .filter((o) => !["topshirildi", "mijoz_rad_etdi"].includes(o.holat))
      .reduce((a, o) => a + Number(o.jami_narx || 0), 0);
    const sanoq: Record<string, number> = {};
    for (const o of tasdiqlangan) for (const m of o.mahsulotlar || []) sanoq[m.nomi] = (sanoq[m.nomi] || 0) + Number(m.soni || 0);
    const top = Object.entries(sanoq).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { tasdiqlangan: tasdiqlangan.length, topshirilgan: topshirilgan.length, tushum, kutilayotgan, top };
  }, [orders]);

  if (loading) return <Loader />;

  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <Card>
        <Text style={styles.h}>📊 Umumiy</Text>
        <Field label="Buyurtmalar" value={String(orders.length)} />
        <Field label="To'lovi tasdiqlangan" value={String(st.tasdiqlangan)} />
        <Field label="Topshirilgan" value={String(st.topshirilgan)} />
        <Field label="Mahsulotlar" value={String(products.length)} />
        <View style={styles.tushum}>
          <Text style={styles.tushumLabel}>Topshirilganlardan tushum</Text>
          <Text style={styles.tushumVal}>{money(st.tushum)} so'm</Text>
        </View>
        <Field label="Jarayondagi buyurtmalar summasi" value={`${money(st.kutilayotgan)} so'm`} />
      </Card>

      <Card>
        <Text style={styles.h}>🔥 Eng ko'p sotilgan</Text>
        {st.top.length === 0 ? (
          <Text style={styles.muted}>Hali sotuv yo'q.</Text>
        ) : (
          st.top.map(([nomi, soni], i) => (
            <View key={nomi} style={styles.topRow}>
              <Text style={styles.topName}>{i + 1}. {nomi}</Text>
              <Text style={styles.topCnt}>{soni} dona</Text>
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  h: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginBottom: 10 },
  muted: { color: colors.textMuted, fontSize: 13 },
  tushum: {
    marginVertical: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  tushumLabel: { color: colors.textMuted },
  tushumVal: { fontSize: 20, fontWeight: "800", color: colors.gold },
  topRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5 },
  topName: { color: colors.text, fontWeight: "600", flex: 1 },
  topCnt: { color: colors.store, fontWeight: "700" },
});
