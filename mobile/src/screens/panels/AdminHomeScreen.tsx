/**
 * Admin paneli — do'kon tanlash + vositalar (4.1).
 * Do‘kon admini backendda mavjud boshqaruv imkoniyatlarini ishlatadi:
 * mahsulotlar, buyurtmalar, promo, profil, yetkazish va olib ketish punktlari.
 */
import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../../api";
import { colors, radius, spacing, font } from "../../theme";
import { Screen, Loader, Empty } from "./PanelUI";

type Store = { id: number; nomi: string; holat: string; turi:string; tarif_turi:string; obuna_tugashi?:string|null };

const TOOLS: {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  screen: string;
}[] = [
  { key: "p", label: "Mahsulotlar", icon: "cube-outline", screen: "AdminProducts" },
  { key: "o", label: "Buyurtmalar", icon: "receipt-outline", screen: "AdminOrders" },
  { key: "pr", label: "Promo kod", icon: "pricetag-outline", screen: "AdminPromo" },
  { key: "cfg", label: "Do‘kon sozlamalari", icon: "settings-outline", screen: "AdminStoreSettings" },
  { key: "z", label: "Yetkazish hududlari", icon: "map-outline", screen: "AdminZones" },
  { key: "pk", label: "Olib ketish punktlari", icon: "location-outline", screen: "AdminPickupPoints" },
];

export default function AdminHomeScreen({ navigation }: any) {
  const [stores, setStores] = useState<Store[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { ok, data } = await api<Store[]>("/api/admin/stores");
    const list = ok && Array.isArray(data) ? data : [];
    setStores(list);
    setSel((cur) => cur ?? (list[0]?.id ?? null));
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <Loader />;
  if (!stores.length)
    return <Empty text="Sizga biriktirilgan do'kon yo'q." />;

  const store = stores.find((s) => s.id === sel) || stores[0];
  const expired = !!store.obuna_tugashi && new Date(store.obuna_tugashi).getTime() < Date.now();
  const locked = store.holat !== "faol" || expired;

  return (
    <Screen>
      {stores.length > 1 && (
        <View style={styles.picker}>
          {stores.map((s) => (
            <TouchableOpacity
              key={s.id}
              onPress={() => setSel(s.id)}
              style={[styles.pill, s.id === sel && styles.pillActive]}
            >
              <Text style={[styles.pillText, s.id === sel && styles.pillTextActive]}>
                {s.nomi}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={styles.hero}>
        <Text style={styles.storeName}>🏬 {store.nomi}</Text>
        <Text style={styles.holat}>Holat: {store.holat}</Text>
        <Text style={styles.balLabel}>Tarif: {String(store.tarif_turi||"lite").toUpperCase()}</Text>
        <Text style={styles.bal}>{store.obuna_tugashi ? `Obuna: ${new Date(store.obuna_tugashi).toLocaleDateString()}` : "Obuna muddati belgilanmagan"}</Text>
      </View>

      {locked ? <View style={styles.locked}><Ionicons name="lock-closed" size={26} color={colors.sale}/><Text style={styles.lockTitle}>{expired?"Obuna muddati tugagan":"Do‘kon vaqtincha to‘xtatilgan"}</Text><Text style={styles.lockText}>{expired?"Do‘kon boshqaruvini davom ettirish uchun obunani yangilang.":"Do‘kon platforma tomonidan vaqtincha to‘xtatilgan. Superadmin bilan bog‘laning."}</Text>{expired&&<TouchableOpacity style={styles.renew} onPress={()=>navigation.navigate("BecomeSeller",{sorovTuri:"yangilash",dokonTuri:store.turi,tarifTuri:store.tarif_turi,dokonNomi:store.nomi})}><Text style={styles.renewText}>Obunani yangilash</Text></TouchableOpacity>}</View> : <>
        {store.tarif_turi==="lite"&&<TouchableOpacity style={styles.upgrade} onPress={()=>navigation.navigate("BecomeSeller",{sorovTuri:"pro_otish",dokonTuri:store.turi,tarifTuri:"pro",dokonNomi:store.nomi})}><Ionicons name="sparkles-outline" size={18} color={colors.brand}/><Text style={styles.upgradeText}>Pro tarifga o‘tish</Text><Ionicons name="chevron-forward" size={17} color={colors.brand}/></TouchableOpacity>}
        <View style={styles.grid}>
        {TOOLS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={styles.tool}
            onPress={() =>
              navigation.navigate(t.screen, { storeId: store.id, storeNomi: store.nomi })
            }
          >
            <Ionicons name={t.icon} size={26} color={colors.brand} />
            <Text style={styles.toolText}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View></>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  upgrade:{flexDirection:"row",alignItems:"center",gap:9,backgroundColor:colors.brandSoft,borderRadius:12,padding:14,marginBottom:14},
  upgradeText:{flex:1,color:colors.brand,fontWeight:"900"},
  locked:{backgroundColor:colors.saleSoft,borderRadius:radius.lg,padding:18,alignItems:"center",gap:8},
  lockTitle:{fontSize:16,fontWeight:"900",color:colors.text},
  lockText:{fontSize:12,color:colors.textMuted,textAlign:"center",lineHeight:18},
  renew:{backgroundColor:colors.brand,borderRadius:11,paddingHorizontal:18,paddingVertical:12,marginTop:5},
  renewText:{color:"#fff",fontWeight:"900"},
  picker: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: spacing.md },
  pill: {
    paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999,
    backgroundColor: colors.secondaryBg,
  },
  pillActive: { backgroundColor: colors.store },
  pillText: { color: colors.textMuted, fontWeight: "700" },
  pillTextActive: { color: "#fff" },
  hero: {
    backgroundColor: colors.cardTop, borderWidth: 1, borderColor: colors.line,
    borderRadius: radius.lg, padding: spacing.xl, marginBottom: spacing.lg,
  },
  storeName: { fontSize: font.h1, fontWeight: "800", color: colors.store },
  holat: { color: colors.textMuted, marginTop: 2 },
  balLabel: { color: colors.textMuted, marginTop: 14, fontSize: 12 },
  bal: { fontSize: 26, fontWeight: "800", color: colors.gold },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tool: {
    width: "47%", flexGrow: 1, backgroundColor: colors.bg, borderWidth: 1,
    borderColor: colors.line, borderRadius: radius.lg, paddingVertical: 22,
    alignItems: "center", gap: 8,
  },
  toolText: { fontWeight: "700", color: colors.text },
});
