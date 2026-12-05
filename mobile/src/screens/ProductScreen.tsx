/**
 * Mahsulot sahifasi — 2026 savdo me'yorlari.
 *
 *   • To'liq kenglikdagi rasm, ustida orqaga/ulashish tugmalari (suzuvchi).
 *   • Ma'lumot oppoq kartochkada, rasm ustiga chiqib turadi (qatlamlilik).
 *   • Pastda DOIMIY amal paneli — barmoq uchun qulay (thumb zone).
 *   • O'lcham/rang — tanlanganda aniq belgilangan chiplar (rangda — rang namunasi).
 *   • Nom ostida yulduzcha baho va nechta sotilgani; bosilsa «Fikrlar»ga o'tadi.
 *   • Chegirma: foiz, qancha tejaladi va tugashiga necha kun qolgani.
 *   • «Xususiyatlar» jadvali va «Fikrlar» (yozish — faqat ro'yxatdan o'tganlar).
 */
import React, { useState, useRef, useEffect } from "react";
import { View, StyleSheet, Image, ScrollView, TouchableOpacity, Alert, Animated, Share, Dimensions } from "react-native";
import { Text } from "../ui/Matn";
import { Ionicons } from "../ui/Ikonka";
import { api, money } from "../api";
import { colors, radius, spacing, font, shadow, tracking } from "../theme";
import { Glass, ChegirmaTaymer } from "../ui/Glass";
import { Product, StoreDetail, effPrice, rasmlar, nisbat, holatBelgisi, sotibBolmaydi, variantNarxi, birlikYozuvi, birlikQoshimcha } from "../types";
import { Badge } from "../ui/Form";
import { useCart } from "../cart/CartContext";
import { Yulduzlar, YULDUZ } from "../ui/Stars";
import { Sharhlar } from "../ui/Sharhlar";
import { QaynoqBanner, qaynoqFaol } from "../ui/Qaynoq";

/** Rang nomi → namunasi (topilmasa namuna ko'rsatilmaydi). */
const RANGLAR: Record<string, string> = {
  qora: "#111111", oq: "#FFFFFF", qizil: "#E53935", "ko'k": "#1E63D6", "ko‘k": "#1E63D6", kok: "#1E63D6",
  yashil: "#2E9E5B", sariq: "#F5C518", kulrang: "#9AA0A6", jigarrang: "#7B4A2A", pushti: "#F48FB1",
  binafsha: "#7E57C2", "to'q sariq": "#FB8C00", "to‘q sariq": "#FB8C00", havorang: "#64B5F6", bej: "#E8D7B9",
  "to'q ko'k": "#1A2A6C", kumush: "#C0C0C0", oltin: "#D4AF37",
  black: "#111111", white: "#FFFFFF", red: "#E53935", blue: "#1E63D6", green: "#2E9E5B", gray: "#9AA0A6", grey: "#9AA0A6",
};
const rangKodi = (nom: string) => RANGLAR[nom.trim().toLowerCase()] || null;

const { width: EKRAN } = Dimensions.get("window");
const parse = (s?: string | null) =>
  (s || "").split(",").map((x) => x.trim()).filter(Boolean);

export default function ProductScreen({ route, navigation }: any) {
  const p: Product = route.params.product;
  const { add, count } = useCart();
  const olchamlar = parse(p.olcham);
  const ranglar = parse(p.rang);
  const [olcham, setOlcham] = useState<string | null>(olchamlar.length === 1 ? olchamlar[0] : null);
  const [rang, setRang] = useState<string | null>(ranglar.length === 1 ? ranglar[0] : null);
  const variantlar = p.variantlar || [];
  const [variant, setVariant] = useState<string | null>(variantlar.length === 1 ? variantlar[0].nomi : null);
  const qadam = Math.max(1, p.qadam || 1);
  const birlikli = !!p.birlik && p.birlik !== "dona";
  const [soni, setSoni] = useState(qadam);
  const [toast, setToast] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const [fikrY, setFikrY] = useState(0);
  const [reyting, setReyting] = useState<{ ortacha: number | null; soni: number }>({ ortacha: p.reyting ?? null, soni: p.sharhlar_soni || 0 });
  const suratlar = rasmlar(p);
  const nisbatSoni = nisbat(p);
  const [joriy, setJoriy] = useState(0);
  const tanlanganV = variantlar.find((v) => v.nomi === variant) || null;
  const sotuv = tanlanganV ? variantNarxi(p, variant) : effPrice(p);
  const aslNarx = tanlanganV ? tanlanganV.narx : p.narxi;
  const qaynoq = qaynoqFaol(p);
  const foiz = p.umumiy_foiz || p.skidka_foizi || 0;
  const chegirma = foiz > 0;
  // Kafe mahsulotida do'kon ochiq/yopiqligi sotib olishni bloklaydi.
  const kafe = !!route.params?.kafe || p.porsiya != null || p.tayyorlanish_daq != null;
  const [store, setStore] = useState<StoreDetail | null>(null);
  useEffect(() => {
    if (!kafe) return;
    api<StoreDetail>(`/api/stores/${p.store_id}`).then((r) => { if (r.ok && r.data) setStore(r.data); });
  }, [kafe, p.store_id]);
  const blok = sotibBolmaydi(p, store ? store.ochiq !== false : true) || (store?.sotish_toxtatilgan ? "Hozircha sotish to'xtatilgan" : null);
  const holat = !kafe ? holatBelgisi(p) : null;

  function tanlovOk() {
    if (blok) {
      Alert.alert("Sotib olib bo'lmaydi", blok);
      return false;
    }
    if (olchamlar.length && !olcham) {
      Alert.alert("O'lcham", "O'lchamni tanlang.");
      return false;
    }
    if (ranglar.length && !rang) {
      Alert.alert("Rang", "Rangni tanlang.");
      return false;
    }
    if (variantlar.length && !variant) {
      Alert.alert(p.variant_turi || "Variant", `${p.variant_turi || "Variant"}ni tanlang.`);
      return false;
    }
    return true;
  }

  function addToCart() {
    if (!tanlovOk()) return;
    add(p, olcham, rang, variant, soni);
    setToast("Savatga qo'shildi");
  }

  function buyNow() {
    if (!tanlovOk()) return;
    add(p, olcham, rang, variant, soni);
    navigation.navigate("Savat");
  }

  const Chips = ({
    vals, sel, onSel, rangli,
  }: { vals: string[]; sel: string | null; onSel: (v: string) => void; rangli?: boolean }) => (
    <View style={styles.chips}>
      {vals.map((v) => {
        const faol = sel === v;
        const kod = rangli ? rangKodi(v) : null;
        return (
          <TouchableOpacity
            key={v} onPress={() => onSel(v)} activeOpacity={0.8}
            style={[styles.chip, faol && styles.chipOn, !!kod && { paddingLeft: 10 }]}
          >
            {!!kod && <View style={[styles.namuna, { backgroundColor: kod }]} />}
            <Text style={[styles.chipText, faol && styles.chipTextOn]}>{v}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const tejash = chegirma ? Math.max(0, aslNarx - sotuv) : 0;
  const xususiyatlar: [string, string][] = ([
    ["Kategoriya", p.kategoriya || ""],
    ["Holati", !kafe && holat ? holat.text.replace(/^\S+\s/, "") : ""],
    ["O'lchamlar", olchamlar.join(", ")],
    ["Ranglar", ranglar.join(", ")],
    ["Porsiya", kafe ? p.porsiya || "" : ""],
    [p.variant_turi || "Variantlar", variantlar.map((v) => v.nomi).join(", ")],
    ["O'lchov birligi", birlikli ? birlikYozuvi(p.birlik) : ""],
    ["Omborda", p.miqdor == null ? "" : p.miqdor > 0 ? `${p.miqdor} ${birlikYozuvi(p.birlik)}` : "Qolmagan"],
    ["Sotuvchi", p.store_nomi || ""],
  ] as [string, string][]).filter(([, v]) => !!v);

  return (
    <View style={styles.container}>
      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        {/* Rasm karuseli — turli nisbatlarni qo'llab-quvvatlaydi */}
        <View style={[styles.imgWrap, { height: EKRAN / nisbatSoni }]}>
          {suratlar.length ? (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) =>
                setJoriy(Math.round(e.nativeEvent.contentOffset.x / EKRAN))
              }
            >
              {suratlar.map((u, i) => (
                <Image
                  key={i}
                  source={{ uri: u }}
                  style={{ width: EKRAN, height: EKRAN / nisbatSoni }}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          ) : (
            <Text style={{ fontSize: 72, opacity: 0.4 }}>🛍️</Text>
          )}

          {/* Suzuvchi shisha tugmalar */}
          <View style={styles.suzuvchi}>
            <Glass style={styles.yumaloq}>
              <TouchableOpacity style={styles.yumaloqIch} onPress={() => navigation.goBack()}>
                <Ionicons name="arrow-back" size={20} color={colors.text} />
              </TouchableOpacity>
            </Glass>
            <Glass style={styles.yumaloq}>
              <TouchableOpacity
                style={styles.yumaloqIch}
                onPress={() => Share.share({ message: `${p.nomi} — ${money(sotuv)} som (ARZON)` })}
              >
                <Ionicons name="share-social-outline" size={19} color={colors.text} />
              </TouchableOpacity>
            </Glass>
          </View>

          {/* Sahifa nuqtalari (bir nechta rasm bo'lsa) */}
          {suratlar.length > 1 && (
            <View style={[styles.nuqtalar, qaynoq && { bottom: undefined, top: 72 }]}>
              {suratlar.map((_, i) => (
                <View key={i} style={[styles.nuqta, i === joriy && styles.nuqtaFaol]} />
              ))}
            </View>
          )}

          {/* 🔥 Qaynoq chegirma — rasm ustida katta qizil blok; oddiy chegirmada — kichik yorliq */}
          {qaynoq ? <QaynoqBanner p={p} sotuv={sotuv} /> : chegirma && (
            <View style={styles.saleTag}>
              <Text style={styles.saleText}>−{foiz}%</Text>
            </View>
          )}
        </View>

        {/* Ma'lumot — rasm ustiga chiqib turadi */}
        <View style={styles.body}>
          {!!p.store_nomi && (
            <View style={styles.storeRow}>
              <Ionicons name="storefront-outline" size={14} color={colors.store} />
              <Text style={styles.store}>{p.store_nomi}</Text>
            </View>
          )}
          <Text style={styles.name}>{p.nomi}</Text>

          {/* Baho va sotuvlar — bosilsa fikrlarga tushadi */}
          <TouchableOpacity style={styles.reytingQator} activeOpacity={0.7}
            onPress={() => scrollRef.current?.scrollTo({ y: fikrY, animated: true })}>
            {reyting.soni > 0 && reyting.ortacha != null ? (
              <>
                <Yulduzlar baho={reyting.ortacha} size={15} />
                <Text style={styles.reytingSon}>{reyting.ortacha.toFixed(1)}</Text>
                <Text style={styles.reytingIzoh}>· {reyting.soni} ta fikr</Text>
              </>
            ) : (
              <>
                <Ionicons name="star-outline" size={15} color={YULDUZ} />
                <Text style={styles.reytingIzoh}>Hali baho yo'q</Text>
              </>
            )}
            {!!p.sotilgan && <Text style={styles.reytingIzoh}>· {p.sotilgan} ta sotildi</Text>}
          </TouchableOpacity>

          {holat && (
            <View style={{ marginTop: 8, gap: 6 }}>
              <Badge text={holat.text} tone={holat.tone} />
              {!!p.holat_izohi && <Text style={styles.desc}>{p.holat_izohi}</Text>}
            </View>
          )}
          {kafe && (
            <View style={{ marginTop: 8, gap: 4 }}>
              {!!p.porsiya && <Text style={styles.desc}>🍽 Porsiya: {p.porsiya}</Text>}
              {!!p.tayyorlanish_daq && <Text style={styles.desc}>⏱ Tayyorlanish vaqti: ~{p.tayyorlanish_daq} daq</Text>}
              {store && <Badge text={store.ochiq === false ? "● Kafe yopiq" : "● Kafe ochiq"} tone={store.ochiq === false ? "bad" : "ok"} />}
            </View>
          )}

          <View style={styles.priceRow}>
            <Text style={styles.priceB}>{money(sotuv)}</Text>
            <Text style={styles.som}>{variantlar.length && !tanlanganV ? "som dan" : "som"}{birlikQoshimcha(p)}</Text>
            {sotuv < aslNarx && <Text style={styles.old}>{money(aslNarx)} som</Text>}
          </View>

          {/* Chegirma: foiz, tejash va tugashiga qancha qolgani — shoshilish hissi */}
          {chegirma && (
            <View style={styles.chegirma}>
              <View style={styles.chegirmaFoiz}><Text style={styles.chegirmaFoizText}>−{foiz}%</Text></View>
              <View style={{ flex: 1, gap: 4 }}>
                {tejash > 0 && <Text style={styles.tejash}>{money(tejash)} som tejaysiz</Text>}
                {qaynoq ? <Text style={styles.tejashIzoh}>🔥 Qaynoq chegirma — vaqt cheklangan</Text>
                  : p.skidka_muddati ? <ChegirmaTaymer muddat={p.skidka_muddati} kichik /> : <Text style={styles.tejashIzoh}>Chegirma amalda</Text>}
              </View>
            </View>
          )}

          {variantlar.length > 0 && (
            <>
              <Text style={styles.label}>{p.variant_turi || "Variant"}</Text>
              <View style={styles.chips}>
                {variantlar.map((v) => {
                  const faol = variant === v.nomi;
                  return (
                    <TouchableOpacity key={v.nomi} onPress={() => setVariant(v.nomi)} activeOpacity={0.8}
                      style={[styles.chip, faol && styles.chipOn, { alignItems: "center" }]}>
                      <Text style={[styles.chipText, faol && styles.chipTextOn]}>{v.nomi}</Text>
                      <Text style={[styles.variantNarx, faol && styles.chipTextOn]}>{money(variantNarxi(p, v.nomi))} som</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}
          {olchamlar.length > 0 && (
            <>
              <Text style={styles.label}>O'lcham</Text>
              <Chips vals={olchamlar} sel={olcham} onSel={setOlcham} />
            </>
          )}
          {ranglar.length > 0 && (
            <>
              <Text style={styles.label}>Rang</Text>
              <Chips vals={ranglar} sel={rang} onSel={setRang} rangli />
            </>
          )}

          {!blok && (birlikli || qadam > 1) && (
            <>
              <Text style={styles.label}>Miqdor{birlikli ? ` (${birlikYozuvi(p.birlik)})` : ""}</Text>
              <View style={styles.miqdorQator}>
                <TouchableOpacity style={styles.miqdorBtn} onPress={() => setSoni((x) => Math.max(qadam, x - qadam))}>
                  <Text style={styles.miqdorBelgi}>−</Text>
                </TouchableOpacity>
                <Text style={styles.miqdorSon}>{soni} {birlikYozuvi(p.birlik)}</Text>
                <TouchableOpacity style={styles.miqdorBtn} onPress={() => setSoni((x) => x + qadam)}>
                  <Text style={styles.miqdorBelgi}>＋</Text>
                </TouchableOpacity>
                <Text style={styles.miqdorJami}>= {money(Math.round(sotuv * soni))} som</Text>
              </View>
              {qadam > 1 && <Text style={styles.tejashIzoh}>Kamida {qadam} {birlikYozuvi(p.birlik)}, {qadam} tadan qo'shiladi.</Text>}
            </>
          )}

          {!!p.tavsif && (
            <>
              <Text style={styles.label}>Tavsif</Text>
              <Text style={styles.desc}>{p.tavsif}</Text>
            </>
          )}

          {p.miqdor != null && p.miqdor > 0 && p.miqdor <= 5 && (
            <View style={styles.oz}>
              <Ionicons name="flame-outline" size={15} color={colors.sale} />
              <Text style={styles.ozText}>Kam qoldi — {p.miqdor} dona</Text>
            </View>
          )}

          {xususiyatlar.length > 0 && (
            <>
              <Text style={styles.label}>Xususiyatlar</Text>
              <View style={styles.jadval}>
                {xususiyatlar.map(([k, v], i) => (
                  <View key={k} style={[styles.jQator, i > 0 && styles.jChiziq]}>
                    <Text style={styles.jKalit}>{k}</Text>
                    <Text style={styles.jQiymat}>{v}</Text>
                  </View>
                ))}
              </View>
            </>
          )}

          <View onLayout={(e) => setFikrY(EKRAN / nisbatSoni - 24 + e.nativeEvent.layout.y)}>
            <Sharhlar productId={p.id} navigation={navigation}
              onYangilandi={(ortacha, soni) => setReyting({ ortacha, soni })} />
          </View>
        </View>
      </ScrollView>

      {/* Doimiy amal paneli */}
      <View style={styles.bar}>
        {blok ? (
          <View style={[styles.buy, styles.disabled]}>
            <Text style={styles.buyText}>{blok}</Text>
          </View>
        ) : (
          <>
            <TouchableOpacity style={styles.cartBtn} onPress={addToCart} activeOpacity={0.85}>
              <Ionicons name="bag-add-outline" size={20} color={colors.brand} />
              {count > 0 && (
                <View style={styles.miniBadge}>
                  <Text style={styles.miniBadgeText}>{count}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.buy} onPress={buyNow} activeOpacity={0.85}>
              <Text style={styles.buyText}>Sotib olish · {money(Math.round(sotuv * soni))} som</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      <Toast text={toast} onHide={() => setToast(null)} />
    </View>
  );
}

function Toast({ text, onHide }: { text: string | null; onHide: () => void }) {
  const y = useRef(new Animated.Value(90)).current;
  useEffect(() => {
    if (!text) return;
    Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 9 }).start();
    const t = setTimeout(() => {
      Animated.timing(y, { toValue: 90, duration: 180, useNativeDriver: true })
        .start(() => onHide());
    }, 1500);
    return () => clearTimeout(t);
  }, [text]);
  if (!text) return null;
  return (
    <Animated.View style={[styles.toast, { transform: [{ translateY: y }] }]}>
      <Ionicons name="checkmark-circle" size={18} color="#4ADE80" />
      <Text style={styles.toastText}>{text}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  variantNarx: { fontSize: 11, color: colors.textMuted, marginTop: 2, fontWeight: "700" },
  miqdorQator: { flexDirection: "row", alignItems: "center", gap: 12 },
  miqdorBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
  miqdorBelgi: { fontSize: 20, fontWeight: "900", color: colors.text },
  miqdorSon: { minWidth: 70, textAlign: "center", fontSize: font.h3, fontWeight: "900", color: colors.text },
  miqdorJami: { flex: 1, textAlign: "right", fontWeight: "800", color: colors.brandDark },
  container: { flex: 1, backgroundColor: colors.bgSoft },

  imgWrap: {
    width: EKRAN, backgroundColor: colors.secondaryBg,
    alignItems: "center", justifyContent: "center",
  },
  img: { width: "100%", height: "100%" },
  suzuvchi: {
    position: "absolute", top: spacing.md, left: spacing.lg, right: spacing.lg,
    flexDirection: "row", justifyContent: "space-between",
  },
  yumaloq: { width: 42, height: 42, borderRadius: 21 },
  yumaloqIch: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
  nuqtalar: {
    position: "absolute", bottom: 34, alignSelf: "center",
    flexDirection: "row", gap: 6,
  },
  nuqta: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  nuqtaFaol: { width: 20, backgroundColor: "#fff" },
  saleTag: {
    position: "absolute", left: spacing.lg, bottom: spacing.xl + 12,
    backgroundColor: colors.sale, paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: radius.xs,
  },
  saleText: { color: "#fff", fontWeight: "900", fontSize: font.small },

  body: {
    backgroundColor: colors.bg, marginTop: -24,
    borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    padding: spacing.xl, paddingTop: spacing.lg, gap: 6,
  },
  storeRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  store: { color: colors.store, fontWeight: "700", fontSize: font.small },
  name: {
    fontSize: font.h1, fontWeight: "800", color: colors.text,
    letterSpacing: tracking.h1, lineHeight: 30, marginTop: 4,
  },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 8 },
  priceB: {
    fontSize: font.hero, fontWeight: "900", color: colors.text,
    letterSpacing: tracking.hero,
  },
  som: { fontSize: font.body, color: colors.textMuted },
  old: {
    color: colors.textFaint, textDecorationLine: "line-through",
    fontSize: font.small, marginLeft: 4,
  },

  label: {
    color: colors.text, marginTop: spacing.lg, marginBottom: 8,
    fontSize: font.h3, fontWeight: "800", letterSpacing: tracking.h2,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minWidth: 52, height: 42, justifyContent: "center", alignItems: "center", flexDirection: "row",
    paddingHorizontal: 16, borderRadius: radius.sm,
    backgroundColor: colors.secondaryBg, borderWidth: 2, borderColor: "transparent",
  },
  chipOn: { backgroundColor: colors.bg, borderColor: colors.text },
  chipText: { color: colors.textMuted, fontWeight: "700" },
  chipTextOn: { color: colors.text },
  desc: { color: colors.textMuted, lineHeight: 22, fontSize: font.body },
  namuna: { width: 16, height: 16, borderRadius: 8, marginRight: 8, borderWidth: 1, borderColor: "rgba(0,0,0,0.15)" },
  reytingQator: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 6, alignSelf: "flex-start" },
  reytingSon: { fontWeight: "900", color: colors.text, fontSize: font.small + 1 },
  reytingIzoh: { color: colors.textMuted, fontSize: font.small, fontWeight: "600" },
  chegirma: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.saleSoft },
  chegirmaFoiz: { backgroundColor: colors.sale, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 8 },
  chegirmaFoizText: { color: "#fff", fontWeight: "900", fontSize: font.h3 },
  tejash: { color: colors.sale, fontWeight: "900", fontSize: font.body },
  tejashIzoh: { color: colors.sale, fontWeight: "700", fontSize: font.small },
  jadval: { borderRadius: radius.md, backgroundColor: colors.bgSoft, paddingHorizontal: spacing.md },
  jQator: { flexDirection: "row", paddingVertical: 10, gap: 12 },
  jChiziq: { borderTopWidth: 1, borderTopColor: colors.line },
  jKalit: { width: 110, color: colors.textMuted, fontSize: font.small, fontWeight: "600" },
  jQiymat: { flex: 1, color: colors.text, fontSize: font.small, fontWeight: "700" },

  oz: {
    flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.lg,
    backgroundColor: colors.saleSoft, borderRadius: radius.sm, padding: 12,
  },
  ozText: { color: colors.sale, fontWeight: "700", fontSize: font.small },

  bar: {
    flexDirection: "row", gap: 10, paddingHorizontal: spacing.lg,
    paddingTop: spacing.md, paddingBottom: spacing.lg,
    backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.lineSoft,
  },
  cartBtn: {
    width: 56, height: 54, borderRadius: radius.md, backgroundColor: colors.brandSoft,
    alignItems: "center", justifyContent: "center",
  },
  miniBadge: {
    position: "absolute", top: 6, right: 6, minWidth: 18, height: 18,
    borderRadius: 9, backgroundColor: colors.sale,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 4,
  },
  miniBadgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  buy: {
    flex: 1, height: 54, backgroundColor: colors.store, borderRadius: radius.md,
    alignItems: "center", justifyContent: "center", ...shadow.md,
  },
  buyText: { color: "#fff", fontWeight: "800", fontSize: font.h3 },
  disabled: { backgroundColor: colors.textFaint, shadowOpacity: 0, elevation: 0 },

  toast: {
    position: "absolute", left: spacing.lg, right: spacing.lg, bottom: 90,
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: "rgba(15,17,21,0.95)", borderRadius: radius.md,
    paddingVertical: 14, paddingHorizontal: 16, ...shadow.lg,
  },
  toastText: { color: "#fff", fontWeight: "600", fontSize: font.body },
});
