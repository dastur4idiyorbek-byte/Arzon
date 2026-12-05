/**
 * Savat va buyurtma berish. Har bir do'kon alohida buyurtma (backend ham shunday ishlaydi):
 *  • Yetkazib berish super-admin kaliti bilan yoqiladi (useYetkazish). O'chiq — faqat punktdan olib ketish.
 *  • Kafe: saboy (kafedan olib ketish), 100% oldindan.
 *  • Magazin / Punktdan olish: 100% oldindan (Lite punktda rasm + xarita majburiy).
 *  • Magazin / Yetkazib berish: hudud + soat oralig'i, manzil/GPS.
 *      Oldindan = 50% tovar + 100% kuryer; qo'liga borganda = qolgan 50% tovar.
 * Backend: POST /api/checkout, GET /api/stores/{id}, GET /api/hududlar, POST /api/promo/check.
 */
import React, { useEffect, useMemo, useState } from "react";
import { View, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert, Image } from "react-native";
import { Text } from "../ui/Matn";
import { Ionicons } from "../ui/Ikonka";
import { api, money, xatoMatni } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { CartLine, Hudud, PickupPoint, StoreDetail, qatorNarxi, rasmUrl, toliqUrl, birlikYozuvi, birlikQoshimcha } from "../types";
import { useCart } from "../cart/CartContext";
import { useRequireAuth } from "../auth/AuthContext";
import { Chips, Input, PrimaryButton } from "../ui/Form";
import { joriyJoy } from "../location";
import { googleMapsUrl, yandexMapsUrl, openUrl } from "../maps";
import { useYetkazish } from "../sozlamalar";

type Tur = "pickup" | "kuryer";
type Sozlama = {
  tur: Tur; pickupId: number | null; hududId: number | null; manzil: string;
  lat: number | null; lng: number | null; platformaHudud?: boolean;
};
const BOSH: Sozlama = { tur: "pickup", pickupId: null, hududId: null, manzil: "", lat: null, lng: null };

/** "14:00" / "14:00-16:00" / "14" -> 14 */
function boshlanishSoat(h?: Hudud | null): number | null {
  const m = (h?.boshlanish_soati || h?.vaqt_oraligi || "").match(/\d{1,2}/);
  return m ? Number(m[0]) : null;
}

export default function CartScreen({ navigation }: any) {
  const { lines, changeQty, removeStore, keyOf } = useCart();
  const kirish = useRequireAuth();
  const yetkazish = useYetkazish();
  const [stores, setStores] = useState<Record<number, StoreDetail>>({});
  const [sozlama, setSozlama] = useState<Record<number, Sozlama>>({});
  const [hududlar, setHududlar] = useState<Record<string, Hudud[]>>({});
  const [punktlar, setPunktlar] = useState<Record<number, PickupPoint[] | null>>({});
  const [promo, setPromo] = useState("");
  const [promoHolat, setPromoHolat] = useState<any>(null);
  const [qoida, setQoida] = useState(false);
  const [busy, setBusy] = useState(false);

  const guruhlar = useMemo(() => {
    const m = new Map<number, CartLine[]>();
    lines.forEach((l) => m.set(l.product.store_id, [...(m.get(l.product.store_id) || []), l]));
    return Array.from(m.entries());
  }, [lines]);
  const idKey = guruhlar.map(([id]) => id).join(",");

  useEffect(() => {
    guruhlar.forEach(([id]) => {
      if (stores[id]) return;
      api<StoreDetail>(`/api/stores/${id}`).then((r) => { if (r.ok && r.data) setStores((s) => ({ ...s, [id]: r.data! })); });
    });
  }, [idKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const sz = (id: number): Sozlama => {
    const v = sozlama[id] || BOSH;
    // Yetkazib berish o'chiq (yoki kafe — backend kafeni doim saboy qiladi) → faqat olib ketish.
    return yetkazish && stores[id]?.turi !== "kafe" ? v : { ...v, tur: "pickup" };
  };
  const setSz = (id: number, p: Partial<Sozlama>) => setSozlama((s) => ({ ...s, [id]: { ...(s[id] || BOSH), ...p } }));

  /** Do'kon uchun tegishli hududlar (do'kon o'zi yetkazsa — o'z jadvali, platforma bo'lsa — umumiy). */
  async function hududYukla(id: number, platforma: boolean) {
    const key = `${id}|${platforma ? "p" : "o"}`;
    if (hududlar[key]) return;
    const r = await api<Hudud[]>(`/api/hududlar?store_id=${id}`);
    const all = r.ok && Array.isArray(r.data) ? r.data : [];
    setHududlar((h) => ({ ...h, [key]: all.filter((z) => (platforma ? z.store_id == null : z.store_id === id)) }));
  }
  async function punktYukla(id: number) {
    if (id in punktlar) return;
    const r = await api<PickupPoint[]>(`/api/stores/${id}/pickup-points`);
    setPunktlar((p) => ({ ...p, [id]: r.ok && Array.isArray(r.data) ? r.data.filter((x) => x.holat !== "nofaol") : null }));
  }

  useEffect(() => {
    guruhlar.forEach(([id]) => {
      const st = stores[id];
      if (!st || st.turi === "kafe") return;
      const s = sz(id);
      if (s.tur === "kuryer") hududYukla(id, st.yetkazish_rejimi === "platforma" || !!s.platformaHudud);
      else punktYukla(id);
    });
  }, [idKey, stores, sozlama]); // eslint-disable-line react-hooks/exhaustive-deps

  function hisob(id: number, items: CartLine[]) {
    const st = stores[id];
    const s = sz(id);
    let tovar = items.reduce((a, l) => a + qatorNarxi(l) * l.soni, 0);
    // Asl narx (chegirmasiz) — xaridor qancha tejayotganini ko'rsin.
    const asl = items.reduce((a, l) => {
      const v = l.variant ? (l.product.variantlar || []).find((x) => x.nomi === l.variant) : null;
      return a + Math.max(v ? v.narx : l.product.narxi, qatorNarxi(l)) * l.soni;
    }, 0);
    const chegirma = Math.max(0, asl - tovar);
    const tovarChegirmali = tovar;
    if (promoHolat?.ok && promoHolat.store_id === id) tovar *= 1 - promoHolat.chegirma_foizi / 100;
    const promo = tovarChegirmali - tovar;
    const kafe = st?.turi === "kafe";
    if (kafe || s.tur === "pickup") return { tovar, asl, chegirma, promo, kuryer: 0, oldindan: tovar, qoldiq: 0, yarim: false };
    const platforma = st?.yetkazish_rejimi === "platforma" || !!s.platformaHudud;
    const zona = (hududlar[`${id}|${platforma ? "p" : "o"}`] || []).find((z) => z.id === s.hududId);
    const kuryer = zona ? Number(zona.narx) : Number(st?.kuryer_narxi || 0);
    return { tovar, asl, chegirma, promo, kuryer, oldindan: tovar * 0.5 + kuryer, qoldiq: tovar * 0.5, yarim: true };
  }

  const jami = guruhlar.reduce((a, [id, items]) => a + hisob(id, items).oldindan, 0);

  async function promoTekshir() {
    const kod = promo.trim();
    if (!kod) return;
    const r = await api<any>("/api/promo/check", { method: "POST", body: { kod, store_ids: guruhlar.map(([id]) => id) } });
    setPromoHolat(r.ok && r.data ? r.data : { ok: false, sabab: "Tekshirib bo'lmadi. Internetni tekshiring." });
  }

  async function joylashuv(id: number) {
    try {
      const j = await joriyJoy();
      if (!j) return Alert.alert("Ruxsat kerak", "Joylashuvga ruxsat bering yoki manzilni qo'lda kiriting.");
      setSz(id, { lat: j.lat, lng: j.lng, manzil: sz(id).manzil || j.manzil || "" });
    } catch {
      Alert.alert("Joylashuv", "Joylashuvni aniqlab bo'lmadi. Manzilni qo'lda kiriting.");
    }
  }

  function tekshir(id: number): string | null {
    const st = stores[id];
    if (!st) return "Do'kon ma'lumoti yuklanmoqda, biroz kuting.";
    if (st.sotish_toxtatilgan) return `${st.nomi}: hozircha sotish to'xtatilgan.`;
    if (st.turi === "kafe" && st.ochiq === false) return `${st.nomi}: kafe hozir yopiq.`;
    const s = sz(id);
    if (st.turi === "kafe") return null;
    if (s.tur === "pickup") {
      const pts = punktlar[id];
      if (st.tarif_turi === "lite" && pts && pts.length === 0) return `${st.nomi} hali olib ketish punktini qo'shmagan — hozircha bu do'kondan buyurtma berib bo'lmaydi.`;
      if (st.tarif_turi === "lite" && !s.pickupId) return `${st.nomi}: olib ketish punktini tanlang.`;
      return null;
    }
    const platforma = st.yetkazish_rejimi === "platforma" || !!s.platformaHudud;
    const zonalar = hududlar[`${id}|${platforma ? "p" : "o"}`] || [];
    if ((platforma || zonalar.length > 0) && !s.hududId) return `${st.nomi}: yetkazish hududi va soatini tanlang.`;
    if (!s.manzil.trim() && s.lat == null) return `${st.nomi}: manzil yoki joylashuv kiriting.`;
    return null;
  }

  async function buyurtma() {
    if (!kirish(navigation)) return;
    for (const [id] of guruhlar) {
      const x = tekshir(id);
      if (x) return Alert.alert("Diqqat", x);
    }
    if (!qoida) return Alert.alert("Qoidalar", "«Qonun-qoidalar bilan tanishdim» belgisini qo'ying.");
    setBusy(true);
    const yaratilgan: any[] = [];
    for (const [id, items] of guruhlar) {
      const st = stores[id];
      const s = sz(id);
      const kafe = st.turi === "kafe";
      const { ok, status, data } = await api<any>("/api/checkout", {
        method: "POST",
        body: {
          items: items.map((l) => ({ product_id: l.product.id, soni: l.soni,
            olcham: l.olcham || undefined, rang: l.rang || undefined, variant: l.variant || undefined })),
          promo_kod: promoHolat?.ok && promoHolat.store_id === id ? promoHolat.kod : undefined,
          yetkazish_turi: s.tur,
          manzil: s.manzil.trim() || undefined,
          lokatsiya_lat: s.lat ?? undefined, lokatsiya_lng: s.lng ?? undefined,
          pickup_point_id: !kafe && s.tur === "pickup" ? s.pickupId ?? undefined : undefined,
          hudud_id: !kafe && s.tur === "kuryer" ? s.hududId ?? undefined : undefined,
        },
      });
      if (ok && data?.buyurtmalar) {
        yaratilgan.push(...data.buyurtmalar);
        removeStore(id);
      } else {
        // Global "faqat platforma kuryeri" yoqilgan bo'lsa, umumiy hududlar kerak bo'ladi.
        if (status === 400 && /hudud/i.test(String(data?.detail || "")) && !kafe && s.tur === "kuryer" && !s.platformaHudud) {
          setSz(id, { platformaHudud: true, hududId: null });
        }
        setBusy(false);
        const bor = yaratilgan.length ? `\n\n(${yaratilgan.length} ta buyurtma allaqachon yaratildi — «Buyurtmalar» bo'limida.)` : "";
        return Alert.alert(`${st.nomi}: buyurtma berilmadi`, xatoMatni(status, data) + bor);
      }
    }
    setBusy(false);
    if (yaratilgan.length === 1) {
      navigation.navigate("OrderPayment", { orderId: yaratilgan[0].id, summa: yaratilgan[0].oldindan_summa });
    } else {
      Alert.alert("✅ Buyurtmalar yaratildi", "Har bir buyurtma uchun to'lov chekini «Buyurtmalar» bo'limida yuklang.",
        [{ text: "OK", onPress: () => navigation.navigate("Buyurtmalar") }]);
    }
  }

  if (!lines.length) {
    return (
      <View style={s.bosh}>
        <Ionicons name="bag-outline" size={64} color={colors.textFaint} />
        <Text style={s.boshText}>Savat bo'sh</Text>
        <TouchableOpacity onPress={() => navigation.navigate("Katalog")}><Text style={s.link}>Katalogga o'tish</Text></TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgSoft }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Text style={s.h1}>Savat</Text>
        {guruhlar.map(([id, items]) => {
          const st = stores[id];
          const x = sz(id);
          const kafe = st?.turi === "kafe";
          const platforma = st?.yetkazish_rejimi === "platforma" || !!x.platformaHudud;
          const zonalar = hududlar[`${id}|${platforma ? "p" : "o"}`] || [];
          const zona = zonalar.find((z) => z.id === x.hududId);
          const h = hisob(id, items);
          const soat = boshlanishSoat(zona);
          const ertaga = !!zona && soat != null && new Date().getHours() >= soat;
          const pts = punktlar[id];
          return (
            <View key={id} style={s.guruh}>
              <Text style={s.dokon}>{kafe ? "🍽️" : "🏪"} {st?.nomi || items[0].product.store_nomi || `Do'kon #${id}`}</Text>
              {items.map((l) => {
                const img = rasmUrl(l.product);
                return (
                  <View key={keyOf(l)} style={s.line}>
                    {img ? <Image source={{ uri: img }} style={s.limg} /> : <View style={[s.limg, { alignItems: "center", justifyContent: "center" }]}><Text>🛍️</Text></View>}
                    <View style={{ flex: 1 }}>
                      <Text style={s.lname} numberOfLines={2}>{l.product.nomi}</Text>
                      {!!(l.variant || l.olcham || l.rang) && <Text style={s.muted}>{[l.variant, l.olcham, l.rang].filter(Boolean).join(" · ")}</Text>}
                      <Text style={s.lprice}>{money(qatorNarxi(l))} som{birlikQoshimcha(l.product)}</Text>
                    </View>
                    <View style={s.qty}>
                      <TouchableOpacity onPress={() => changeQty(keyOf(l), -1)} style={s.qbtn}><Text style={s.qt}>−</Text></TouchableOpacity>
                      <Text style={s.qn}>{l.soni}{l.product.birlik && l.product.birlik !== "dona" ? ` ${birlikYozuvi(l.product.birlik)}` : ""}</Text>
                      <TouchableOpacity onPress={() => changeQty(keyOf(l), 1)} style={s.qbtn}><Text style={s.qt}>＋</Text></TouchableOpacity>
                    </View>
                  </View>
                );
              })}

              {/* Olish usuli */}
              <Text style={s.sub}>{kafe ? "Qanday olasiz?" : "Olish usuli"}</Text>
              {kafe ? (
                <View style={s.info}>
                  <Text style={s.infoText}>🥡 Saboy — tayyor bo'lgach kafedan olib ketasiz.</Text>
                  {!!st?.manzil && <Text style={s.muted}>📍 {st.manzil}</Text>}
                </View>
              ) : yetkazish ? (
                <Chips value={x.tur} onChange={(k) => setSz(id, { tur: k as Tur })}
                  items={[{ key: "pickup", label: "📦 Punktdan olish" }, { key: "kuryer", label: "🚚 Yetkazib berish" }]} />
              ) : (
                <View style={s.info}>
                  <Text style={s.infoText}>📦 Hozircha faqat olib ketish punktidan olasiz.</Text>
                  <Text style={s.muted}>Buyurtma tayyor bo'lgach xabar keladi — QR kodni ko'rsatib olasiz.</Text>
                </View>
              )}

              {!kafe && x.tur === "pickup" && (
                <View>
                  {pts === undefined && <Text style={s.muted}>Punktlar yuklanmoqda…</Text>}
                  {pts === null && <Text style={s.warn}>Punktlar ro'yxatini olib bo'lmadi.{st?.tarif_turi === "lite" ? " Lite do'kondan punktsiz buyurtma berib bo'lmaydi." : ""}</Text>}
                  {pts && pts.length === 0 && (st?.tarif_turi === "lite" ? (
                    <Text style={s.warn}>Do'kon hali olib ketish punktini qo'shmagan — hozircha buyurtma berib bo'lmaydi.</Text>
                  ) : (
                    <View style={s.punkt}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.lname}>🏪 Do'konning o'zidan olasiz</Text>
                        {!!st?.manzil && <Text style={s.muted}>{st.manzil}</Text>}
                        {!!st?.ish_vaqti && <Text style={s.muted}>🕘 {st.ish_vaqti}</Text>}
                        {st?.lokatsiya_lat != null && (
                          <TouchableOpacity onPress={() => openUrl(googleMapsUrl(st.lokatsiya_lat, st.lokatsiya_lng, st.manzil || undefined))}>
                            <Text style={s.link}>🗺 Xaritada ko'rish</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      <Ionicons name="checkmark-circle" size={22} color={colors.store} />
                    </View>
                  ))}
                  {(pts || []).map((p) => (
                    <TouchableOpacity key={p.id} onPress={() => setSz(id, { pickupId: p.id })} style={[s.punkt, x.pickupId === p.id && s.punktOn]}>
                      {p.rasm_url ? <Image source={{ uri: toliqUrl(p.rasm_url)! }} style={s.pimg} /> : null}
                      <View style={{ flex: 1 }}>
                        <Text style={s.lname}>{p.nomi}</Text>
                        <Text style={s.muted}>{p.manzil}</Text>
                        {!!p.ish_vaqti && <Text style={s.muted}>🕘 {p.ish_vaqti}</Text>}
                        {(p.google_maps_link || p.lokatsiya_lat != null) && (
                          <TouchableOpacity onPress={() => openUrl(p.google_maps_link || googleMapsUrl(p.lokatsiya_lat, p.lokatsiya_lng, p.manzil))}>
                            <Text style={s.link}>🗺 Xaritada ko'rish</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      {x.pickupId === p.id && <Ionicons name="checkmark-circle" size={22} color={colors.store} />}
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {!kafe && x.tur === "kuryer" && (
                <View>
                  <Text style={s.sub}>Hudud va soat oralig'i</Text>
                  {zonalar.length === 0 && !platforma && <Text style={s.muted}>Do'kon jadval qo'ymagan — to'g'ridan-to'g'ri manzilga yetkaziladi.</Text>}
                  {zonalar.map((z) => (
                    <TouchableOpacity key={z.id} onPress={() => setSz(id, { hududId: z.id })} style={[s.punkt, x.hududId === z.id && s.punktOn]}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.lname}>{z.hudud_nomi}</Text>
                        <Text style={s.muted}>{z.vaqt_oraligi || z.boshlanish_soati || ""}</Text>
                      </View>
                      <Text style={s.lprice}>+{money(z.narx)} som</Text>
                    </TouchableOpacity>
                  ))}
                  {ertaga && <Text style={s.warn}>⏰ Bugungi soat o'tib ketgan — buyurtma ertaga yetkaziladi.</Text>}
                </View>
              )}

              {x.tur === "kuryer" && (
                <View style={{ marginTop: 8 }}>
                  <Input label="Manzil" value={x.manzil} onChangeText={(t) => setSz(id, { manzil: t })} placeholder="Ko'cha, uy, mo'ljal" />
                  <TouchableOpacity onPress={() => joylashuv(id)} style={s.gps}>
                    <Text style={s.gpsText}>{x.lat != null ? `📍 ${x.lat.toFixed(5)}, ${x.lng?.toFixed(5)} — yuborildi` : "📍 Joylashuvni yuborish"}</Text>
                  </TouchableOpacity>
                  {x.lat != null && (
                    <View style={{ flexDirection: "row", gap: 16 }}>
                      <TouchableOpacity onPress={() => openUrl(googleMapsUrl(x.lat, x.lng))}><Text style={s.link}>Google Maps</Text></TouchableOpacity>
                      <TouchableOpacity onPress={() => openUrl(yandexMapsUrl(x.lat, x.lng))}><Text style={s.link}>Yandex Maps</Text></TouchableOpacity>
                    </View>
                  )}
                </View>
              )}

              {/* Narx tafsiloti */}
              <View style={s.narx}>
                <Row a="Tovarlar narxi" b={`${money(Math.round(h.asl))} som`} />
                {h.chegirma > 0 && <Row a="Chegirma" b={`−${money(Math.round(h.chegirma))} som`} yashil />}
                {h.promo > 0 && <Row a={`Promo kod (−${promoHolat?.chegirma_foizi}%)`} b={`−${money(Math.round(h.promo))} som`} yashil />}
                {h.kuryer > 0 && <Row a="Yetkazib berish" b={`+${money(Math.round(h.kuryer))} som`} />}
                {h.yarim ? (
                  <>
                    <Row a="Oldindan to'lov (50% tovar + kuryer)" b={`${money(Math.round(h.oldindan))} som`} bold />
                    <Row a="Qo'liga borganda (qolgan 50%)" b={`${money(Math.round(h.qoldiq))} som`} />
                  </>
                ) : (
                  <Row a="Oldindan to'lov (100%)" b={`${money(Math.round(h.oldindan))} som`} bold />
                )}
              </View>
            </View>
          );
        })}

        <View style={s.promoRow}>
          <TextInput style={s.promoIn} value={promo} onChangeText={setPromo} placeholder="Promo kod" placeholderTextColor={colors.textFaint} autoCapitalize="characters" />
          <TouchableOpacity style={s.promoBtn} onPress={promoTekshir}><Text style={s.promoBtnText}>Tekshirish</Text></TouchableOpacity>
        </View>
        {promoHolat && (
          <Text style={{ color: promoHolat.ok ? colors.store : colors.sale, fontWeight: "700", marginBottom: 8 }}>
            {promoHolat.ok ? `✅ −${promoHolat.chegirma_foizi}% chegirma` : promoHolat.sabab}
          </Text>
        )}

        <View style={s.qoidaRow}>
          <TouchableOpacity onPress={() => setQoida((v) => !v)} hitSlop={8}>
            <Ionicons name={qoida ? "checkbox" : "square-outline"} size={24} color={qoida ? colors.store : colors.textMuted} />
          </TouchableOpacity>
          <Text style={s.qoidaText} onPress={() => navigation.navigate("Rules")}>
            <Text style={s.link}>Qonun-qoidalar</Text> bilan tanishdim
          </Text>
        </View>
      </ScrollView>

      <View style={s.bar}>
        <View style={{ flex: 1 }}>
          <Text style={s.muted}>Hozir to'lanadi</Text>
          <Text style={s.jami}>{money(Math.round(jami))} som</Text>
        </View>
        <View style={{ width: 180 }}><PrimaryButton label="Buyurtma berish" onPress={buyurtma} busy={busy} /></View>
      </View>
    </View>
  );
}

function Row({ a, b, bold, yashil }: { a: string; b: string; bold?: boolean; yashil?: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, gap: 8 }}>
      <Text style={[s.muted, { flex: 1 }, bold && { color: colors.text, fontWeight: "800" }]}>{a}</Text>
      <Text style={[{ color: yashil ? "#16A34A" : colors.text }, bold && { fontWeight: "900" }]}>{b}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  bosh: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: colors.bgSoft },
  boshText: { fontSize: font.h2, fontWeight: "800", color: colors.text },
  h1: { fontSize: font.h1, fontWeight: "900", color: colors.text, marginBottom: spacing.md },
  guruh: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 14, marginBottom: spacing.md, ...border.hair },
  dokon: { fontSize: font.h3, fontWeight: "900", color: colors.text, marginBottom: 8 },
  line: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  limg: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.secondaryBg },
  lname: { fontWeight: "700", color: colors.text, fontSize: font.body },
  lprice: { fontWeight: "800", color: colors.brandDark, fontSize: font.small },
  muted: { color: colors.textMuted, fontSize: font.small },
  warn: { color: colors.warn, fontWeight: "700", fontSize: font.small, marginVertical: 6 },
  qty: { flexDirection: "row", alignItems: "center", gap: 8 },
  qbtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.secondaryBg, alignItems: "center", justifyContent: "center" },
  qt: { fontWeight: "900", color: colors.text },
  qn: { minWidth: 18, textAlign: "center", fontWeight: "800" },
  sub: { fontSize: font.small, fontWeight: "800", color: colors.textMuted, marginTop: 12, marginBottom: 6 },
  punkt: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: radius.md, marginBottom: 6, ...border.hair },
  punktOn: { borderColor: colors.store, borderWidth: 2, backgroundColor: colors.storeSoft },
  pimg: { width: 64, height: 64, borderRadius: radius.sm },
  link: { color: colors.info, fontWeight: "700", fontSize: font.small },
  gps: { height: 44, borderRadius: radius.md, backgroundColor: colors.infoSoft, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  gpsText: { color: colors.info, fontWeight: "800" },
  info: { padding: 10, borderRadius: radius.md, backgroundColor: colors.storeSoft, gap: 4 },
  infoText: { color: colors.text, fontWeight: "700", fontSize: font.small },
  narx: { marginTop: 10, padding: 10, borderRadius: radius.md, backgroundColor: colors.bgSoft },
  promoRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  promoIn: { flex: 1, height: 46, borderRadius: radius.md, paddingHorizontal: 14, backgroundColor: colors.bg, color: colors.text, ...border.hair },
  promoBtn: { paddingHorizontal: 16, height: 46, borderRadius: radius.md, backgroundColor: colors.text, justifyContent: "center" },
  promoBtnText: { color: "#fff", fontWeight: "800" },
  qoidaRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 },
  qoidaText: { flex: 1, color: colors.text, fontSize: font.body },
  bar: { flexDirection: "row", alignItems: "center", gap: 12, padding: spacing.lg, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  jami: { fontSize: font.h2, fontWeight: "900", color: colors.text },
});
