import React, { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert, Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { api, money } from "../api";
import { colors, radius, spacing, font, shadow , border } from "../theme";
import { effPrice, rasmUrl } from "../types";
import { useCart } from "../cart/CartContext";
import { useAuth } from "../auth/AuthContext";
import { ChegirmaTaymer } from "../ui/Glass";

type Zone = { id:number; hudud_nomi:string; vaqt_oraligi?:string|null; boshlanish_soati?:string|null; narx:number };

export default function CartScreen({ navigation }: any) {
  const { lines, subtotal, changeQty, clear, keyOf } = useCart();
  const { user } = useAuth();
  const [manzil, setManzil] = useState("");
  const [coords, setCoords] = useState<{latitude:number;longitude:number}|null>(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [zones, setZones] = useState<Zone[]>([]);
  const [hududId, setHududId] = useState<number | null>(null);
  const [storeInfo, setStoreInfo] = useState<any>(null);
  const storeIds = Array.from(new Set(lines.map(l => l.product.store_id)));
  const singleStoreId = storeIds.length === 1 ? storeIds[0] : null;

  useEffect(() => {
    let live = true;
    async function loadDelivery() {
      if (!singleStoreId) { setZones([]); setHududId(null); setStoreInfo(null); return; }
      const [store, zone] = await Promise.all([
        api<any>(`/api/stores/${singleStoreId}`),
        api<Zone[]>(`/api/hududlar?store_id=${singleStoreId}`)
      ]);
      if (!live) return;
      setStoreInfo(store.ok ? store.data : null);
      const next = zone.ok && Array.isArray(zone.data) ? zone.data : [];
      setZones(next);
      setHududId(next.length ? next[0].id : null);
    }
    loadDelivery();
    return () => { live = false; };
  }, [singleStoreId]);
  const [busy, setBusy] = useState(false);
  const [promo, setPromo] = useState("");
  const [promoHolat, setPromoHolat] = useState<any>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [acceptedRules, setAcceptedRules] = useState(false);

  const fee = zones.find(z => z.id === hududId)?.narx || Number(storeInfo?.kuryer_narxi || 0);
  // Promo faqat o'ziga tegishli do'kon mahsulotlariga tushadi.
  const promoChegirma = promoHolat?.ok
    ? lines
        .filter((l) => l.product.store_id === promoHolat.store_id)
        .reduce((s, l) => s + effPrice(l.product) * l.soni, 0) *
      (promoHolat.chegirma_foizi / 100)
    : 0;
  const total = Math.max(0, subtotal - promoChegirma) + (storeInfo?.turi === "kafe" ? 0 : fee);
  const upfront = storeInfo?.turi === "kafe" ? total : Math.max(0, subtotal - promoChegirma) * 0.5 + fee;
  const remaining = storeInfo?.turi === "kafe" ? 0 : Math.max(0, subtotal - promoChegirma) * 0.5;

  /** Promo kodni buyurtmadan oldin tekshiradi (mijoz darhol javob ko'rsin). */
  async function promoTekshir() {
    const kod = promo.trim();
    if (!kod) return;
    setPromoBusy(true);
    const storeIds = Array.from(new Set(lines.map((l) => l.product.store_id)));
    const { ok, data } = await api<any>("/api/promo/check", {
      method: "POST", body: { kod, store_ids: storeIds },
    });
    setPromoBusy(false);
    if (ok && data) setPromoHolat(data);
    else setPromoHolat({ ok: false, sabab: "Tekshirib bo'lmadi. Internetni tekshiring." });
  }

  async function useCurrentLocation() {
    setLocationBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert("Joylashuv ruxsati", "Manzilni avtomatik aniqlash uchun joylashuv ruxsatini yoqing. Manzilni qo‘lda ham kiritishingiz mumkin.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      const places = await Location.reverseGeocodeAsync({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      const place = places[0];
      if (place) setManzil([place.street, place.name, place.district, place.city, place.region].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(", "));
      else setManzil(`${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`);
    } catch {
      Alert.alert("Joylashuv aniqlanmadi", "GPS yoqilganini tekshiring yoki manzilni qo‘lda kiriting.");
    } finally { setLocationBusy(false); }
  }

  async function doCheckout() {
    if (!singleStoreId) {
      Alert.alert("Buyurtmalarni ajrating", "Hozirgi server bitta checkout so‘rovida turli do‘konlarning yetkazish usullarini alohida tanlashni qo‘llamaydi. Savatda bitta do‘kon mahsulotlarini qoldirib buyurtma bering.");
      return;
    }
    const isCafe = storeInfo?.turi === "kafe";
    const items = lines.map((l) => ({ product_id: l.product.id, soni: l.soni }));
    const { ok, data } = await api<any>("/api/checkout", {
      method: "POST",
      body: {
        items, yetkazish_turi: isCafe ? "pickup" : "kuryer",
        manzil: isCafe ? null : manzil.trim(),
        hudud_id: !isCafe && hududId ? hududId : undefined,
        lokatsiya_lat: !isCafe && coords ? coords.latitude : undefined,
        lokatsiya_lng: !isCafe && coords ? coords.longitude : undefined,
        promo_kod: promoHolat?.ok ? promoHolat.kod : undefined,
      },
    });
    if (ok) {
      const buyurtmalar: any[] = data.buyurtmalar || [];
      clear();
      // DIQQAT: buyurtma kodi bu yerda KO'RSATILMAYDI — u to'lov
      // tasdiqlangach "Buyurtmalarim"da ochiladi.
      if (buyurtmalar.length === 1) {
        // Bitta do'kon — to'g'ridan to'lov ekraniga o'tamiz.
        const o = buyurtmalar[0];
        Alert.alert(
          "✅ Buyurtma yaratildi",
          "Endi to'lovni amalga oshirib, chekni yuklang. " +
            "Chek tasdiqlangach buyurtma kodingiz beriladi.",
          [{
            text: "To'lovga o'tish",
            onPress: () => navigation.navigate("OrderPayment", {
              orderId: o.id, summa: o.oldindan_summa ?? o.jami_narx,
            }),
          }]
        );
      } else {
        // Rule 10: har do'kon uchun alohida buyurtma -> har biriga alohida chek.
        Alert.alert(
          "✅ Buyurtmalar yaratildi",
          `${buyurtmalar.length} ta do'kon uchun alohida buyurtma ochildi.\n\n` +
            "\"Buyurtmalarim\" bo'limidan har biriga alohida to'lov qiling. " +
            "Har bir chek tasdiqlangach o'sha buyurtmaning kodi beriladi.",
          [{ text: "OK", onPress: () => navigation.navigate("Buyurtmalar") }]
        );
      }
    } else {
      Alert.alert("Xatolik", data?.detail || "Buyurtma berilmadi.");
    }
  }

  async function checkout() {
    if (!user) { navigation.navigate("Login"); return; }
    if (!acceptedRules) return Alert.alert("Qoidalarni tasdiqlang", "Buyurtma berishdan oldin foydalanish qoidalarini o‘qib, rozilik bildiring.");
    if (!lines.length) return;
    if (!singleStoreId) return Alert.alert("Bir do‘konni tanlang", "Hozircha bitta buyurtmada faqat bitta do‘kon mahsulotlarini rasmiylashtirish mumkin.");
    if (!storeInfo) return Alert.alert("Kuting", "Do‘konning yetkazish ma’lumotlari yuklanmoqda.");
    if (storeInfo?.turi !== "kafe" && !manzil.trim()) return Alert.alert("Manzil", "Yetkazish manzilini kiriting.");
    if (storeInfo?.turi !== "kafe" && zones.length > 0 && !hududId) return Alert.alert("Hudud", "Yetkazish hududini tanlang.");
    setBusy(true);
    await doCheckout();
    setBusy(false);
  }

  if (!lines.length) {
    return (
      <View style={styles.empty}>
        <Text style={{ fontSize: 56 }}>🛒</Text>
        <Text style={styles.emptyTitle}>Savatingiz bo'sh</Text>
        <Text style={styles.emptyHint}>Katalogdan yoqqan mahsulotni tanlang.</Text>
        <TouchableOpacity style={styles.primary} onPress={() => navigation.navigate("KatalogTab")}>
          <Text style={styles.primaryText}>Katalogni ko'rish</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl }}>
        {/* Mahsulotlar */}
        <View style={styles.card}>
          {lines.map((l, i) => {
            const img = rasmUrl(l.product);
            return (
              <View key={keyOf(l)} style={[styles.row, i > 0 && styles.rowLine]}>
                <View style={styles.thumb}>
                  {img ? (
                    <Image source={{ uri: img }} style={styles.thumbImg} resizeMode="cover" />
                  ) : (
                    <Text style={{ fontSize: 22 }}>🛍️</Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName} numberOfLines={2}>{l.product.nomi}</Text>
                  {(l.olcham || l.rang) && (
                    <Text style={styles.variant}>
                      {[l.olcham, l.rang].filter(Boolean).join(" · ")}
                    </Text>
                  )}
                  <Text style={styles.rowPrice}>{money(effPrice(l.product))} som</Text>
                </View>
                <View style={styles.qty}>
                  <TouchableOpacity onPress={() => changeQty(keyOf(l), -1)} style={styles.qtyBtn}>
                    <Ionicons
                      name={l.soni === 1 ? "trash-outline" : "remove"}
                      size={16}
                      color={l.soni === 1 ? colors.sale : colors.text}
                    />
                  </TouchableOpacity>
                  <Text style={styles.qtyNum}>{l.soni}</Text>
                  <TouchableOpacity onPress={() => changeQty(keyOf(l), 1)} style={styles.qtyBtn}>
                    <Ionicons name="add" size={16} color={colors.text} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>

        {/* Cafe orders use the backend's pickup flow; shops use courier delivery. */}
        {storeInfo?.turi === "kafe" ? (
          <View style={styles.deliveryNote}><Ionicons name="restaurant-outline" size={18} color={colors.store}/><Text style={styles.deliveryNoteText}>Kafe buyurtmasi: olib ketish va 100% oldindan to‘lov. Kafe yopiq bo‘lsa buyurtma qabul qilinmaydi.</Text></View>
        ) : <>
        <Text style={styles.label}>Yetkazish manzili</Text>
        <View style={styles.inputWrap}>
          <Ionicons name="location-outline" size={18} color={colors.textFaint} />
          <TextInput
            style={styles.input}
            placeholder="Ko‘cha, uy, orientir..."
            placeholderTextColor={colors.textFaint}
            value={manzil}
            onChangeText={setManzil}
          />
        </View>
        <TouchableOpacity style={styles.locationBtn} onPress={useCurrentLocation} disabled={locationBusy}>
          {locationBusy ? <Ionicons name="ellipsis-horizontal" size={17} color={colors.info}/> : <Ionicons name="navigate-outline" size={17} color={colors.info}/>}
          <Text style={styles.locationText}>{locationBusy ? "Joylashuv aniqlanmoqda..." : coords ? "Joylashuv aniqlandi · qayta aniqlash" : "Joriy joylashuvni yuborish"}</Text>
        </TouchableOpacity>
        {zones.length > 0 && <><Text style={styles.label}>Yetkazish hududi va vaqti</Text>{zones.map(z=><TouchableOpacity key={z.id} style={[styles.zone, hududId===z.id&&styles.zoneOn]} onPress={()=>setHududId(z.id)}><View style={{flex:1}}><Text style={styles.zoneName}>{z.hudud_nomi}</Text><Text style={styles.zoneTime}>{z.vaqt_oraligi||z.boshlanish_soati||"Vaqt ko‘rsatilmagan"}</Text></View><Text style={styles.zonePrice}>{money(z.narx)} so‘m</Text><Ionicons name={hududId===z.id?"radio-button-on":"radio-button-off"} size={19} color={colors.brand}/></TouchableOpacity>)}</>}
        </>}

        {/* Promo kod */}
        <Text style={styles.label}>Promo kod</Text>
        <View style={styles.promoRow}>
          <View style={styles.promoInputWrap}>
            <Ionicons name="pricetag-outline" size={18} color={colors.textFaint} />
            <TextInput
              style={styles.input}
              placeholder="Kodni kiriting"
              placeholderTextColor={colors.textFaint}
              value={promo}
              onChangeText={(v) => { setPromo(v); setPromoHolat(null); }}
              autoCapitalize="characters"
            />
          </View>
          <TouchableOpacity
            style={[styles.promoBtn, (!promo.trim() || promoBusy) && { opacity: 0.5 }]}
            onPress={promoTekshir}
            disabled={!promo.trim() || promoBusy}
            activeOpacity={0.85}
          >
            <Text style={styles.promoBtnText}>{promoBusy ? "..." : "Qo'llash"}</Text>
          </TouchableOpacity>
        </View>
        {!!promoHolat && (
          <View style={[styles.promoJavob, promoHolat.ok ? styles.promoOk : styles.promoXato]}>
            <Ionicons
              name={promoHolat.ok ? "checkmark-circle" : "alert-circle"}
              size={16}
              color={promoHolat.ok ? colors.store : colors.sale}
            />
            <Text style={[styles.promoJavobText, { color: promoHolat.ok ? colors.store : colors.sale }]}>
              {promoHolat.ok
                ? `${promoHolat.chegirma_foizi}% chegirma qo'llandi` +
                  (promoHolat.store_nomi ? ` — ${promoHolat.store_nomi}` : "")
                : promoHolat.sabab}
            </Text>
          </View>
        )}
        {promoHolat?.ok && !!promoHolat.muddat && (
          <View style={{ marginTop: 8 }}>
            <ChegirmaTaymer muddat={promoHolat.muddat} />
          </View>
        )}

        <TouchableOpacity style={styles.rulesRow} onPress={()=>setAcceptedRules(v=>!v)}>
          <Ionicons name={acceptedRules?"checkbox":"square-outline"} size={21} color={acceptedRules?colors.store:colors.textMuted}/>
          <Text style={styles.rulesText}>Foydalanish qoidalariga roziman</Text>
          <TouchableOpacity onPress={()=>navigation.navigate("Rules")}><Text style={styles.rulesLink}>O‘qish</Text></TouchableOpacity>
        </TouchableOpacity>

        {/* Hisob-kitob */}
        <View style={styles.summary}>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>Mahsulotlar</Text>
            <Text style={styles.sumVal}>{money(subtotal)} som</Text>
          </View>
          {promoChegirma > 0 && (
            <View style={styles.sumRow}>
              <Text style={[styles.sumLabel, { color: colors.store }]}>
                Promo ({promoHolat.chegirma_foizi}%)
              </Text>
              <Text style={[styles.sumVal, { color: colors.store }]}>
                −{money(promoChegirma)} som
              </Text>
            </View>
          )}
          {storeInfo?.turi !== "kafe" && <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>🚚 Yetkazish</Text>
            <Text style={styles.sumVal}>{money(fee)} so‘m</Text>
          </View>}
          <View style={[styles.sumRow, styles.totalRow]}>
            <Text style={styles.totalT}>Jami</Text>
            <Text style={styles.totalV}>{money(total)} so‘m</Text>
          </View>
          <View style={styles.sumRow}><Text style={[styles.sumLabel,{color:colors.brand,fontWeight:"800"}]}>Hozir to‘lanadi</Text><Text style={[styles.sumVal,{color:colors.brand,fontWeight:"900"}]}>{money(upfront)} so‘m</Text></View>
          {remaining>0&&<View style={styles.sumRow}><Text style={styles.sumLabel}>Yetkazilganda qoldiq</Text><Text style={styles.sumVal}>{money(remaining)} so‘m</Text></View>}
        </View>
      </ScrollView>

      {/* Pastki panel */}
      <View style={styles.bar}>
        <View>
          <Text style={styles.barLabel}>Jami</Text>
          <Text style={styles.barTotal}>{money(total)} som</Text>
        </View>
        <TouchableOpacity
          style={[styles.checkout, busy && { opacity: 0.6 }]}
          onPress={checkout}
          disabled={busy}
          activeOpacity={0.85}
        >
          <Text style={styles.checkoutText}>{busy ? "Yuborilmoqda..." : "Buyurtma berish"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  locationBtn:{flexDirection:"row",alignItems:"center",gap:8,paddingVertical:12},
  locationText:{fontSize:12,fontWeight:"800",color:colors.info},
  rulesRow:{flexDirection:"row",alignItems:"center",gap:8,marginTop:18,padding:12,backgroundColor:colors.bg,borderRadius:12,...border.hair},
  rulesText:{flex:1,fontSize:12,fontWeight:"700",color:colors.text},
  rulesLink:{fontSize:12,fontWeight:"900",color:colors.brand},
  deliveryNote:{flexDirection:"row",gap:10,alignItems:"center",backgroundColor:colors.storeSoft,padding:13,borderRadius:12,marginTop:18},
  deliveryNoteText:{flex:1,color:colors.store,fontSize:12,fontWeight:"700",lineHeight:18},
  zone:{flexDirection:"row",alignItems:"center",gap:10,backgroundColor:colors.bg,borderRadius:12,padding:13,marginBottom:8,...border.hair},
  zoneOn:{borderColor:colors.brand,borderWidth:1.5},
  zoneName:{fontSize:13,fontWeight:"800",color:colors.text},
  zoneTime:{fontSize:11,color:colors.textMuted,marginTop:3},
  zonePrice:{fontSize:12,fontWeight:"900",color:colors.brand},
  empty: {
    flex: 1, alignItems: "center", justifyContent: "center", gap: 10,
    backgroundColor: colors.bgSoft, paddingHorizontal: spacing.xl,
  },
  emptyTitle: { fontSize: font.h2, fontWeight: "800", color: colors.text },
  emptyHint: { color: colors.textMuted, textAlign: "center" },
  primary: {
    backgroundColor: colors.brand, borderRadius: radius.md,
    paddingVertical: 14, paddingHorizontal: 28, marginTop: 8,
  },
  primaryText: { color: "#fff", fontWeight: "800" },

  card: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: spacing.md, ...border.hair },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.lineSoft },
  thumb: {
    width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.secondaryBg,
    alignItems: "center", justifyContent: "center", overflow: "hidden",
  },
  thumbImg: { width: "100%", height: "100%" },
  rowName: { fontWeight: "700", color: colors.text, fontSize: font.body },
  variant: { color: colors.textMuted, fontSize: font.tiny, marginTop: 2 },
  rowPrice: { color: colors.store, fontSize: font.small, marginTop: 3, fontWeight: "700" },
  qty: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: colors.secondaryBg, borderRadius: radius.pill, padding: 3,
  },
  qtyBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  qtyNum: { minWidth: 22, textAlign: "center", fontWeight: "800", color: colors.text },

  label: { marginTop: spacing.xl, marginBottom: 8, color: colors.text, fontWeight: "800", fontSize: font.h3 },
  inputWrap: {
    flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.bg,
    borderRadius: radius.md, paddingHorizontal: 14, height: 50, ...border.hair,
  },
  input: { flex: 1, color: colors.text, fontSize: font.body, padding: 0 },
  promoRow: { flexDirection: "row", gap: 10 },
  promoInputWrap: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: colors.bg, borderRadius: radius.md,
    paddingHorizontal: 14, height: 50, ...border.hair,
  },
  promoBtn: {
    paddingHorizontal: 20, height: 50, borderRadius: radius.md,
    backgroundColor: colors.text, alignItems: "center", justifyContent: "center",
  },
  promoBtnText: { color: "#fff", fontWeight: "800", fontSize: font.small },
  promoJavob: {
    flexDirection: "row", alignItems: "center", gap: 7, marginTop: 10,
    borderRadius: radius.sm, padding: 11,
  },
  promoOk: { backgroundColor: colors.storeSoft },
  promoXato: { backgroundColor: colors.saleSoft },
  promoJavobText: { flex: 1, fontWeight: "700", fontSize: font.small },

  summary: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: spacing.lg, marginTop: spacing.lg, gap: 10, ...border.hair },
  sumRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sumLabel: { color: colors.textMuted },
  sumVal: { color: colors.text, fontWeight: "600" },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.lineSoft, paddingTop: 10 },
  totalT: { fontWeight: "900", fontSize: font.h2, color: colors.text },
  totalV: { fontWeight: "900", fontSize: font.h2, color: colors.gold },

  bar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line,
  },
  barLabel: { color: colors.textMuted, fontSize: font.tiny },
  barTotal: { fontWeight: "900", fontSize: font.h2, color: colors.gold },
  checkout: {
    flex: 1, maxWidth: 220, backgroundColor: colors.brand, borderRadius: radius.md,
    paddingVertical: 15, alignItems: "center",
  },
  checkoutText: { color: "#fff", fontWeight: "800", fontSize: font.body + 1 },
});
