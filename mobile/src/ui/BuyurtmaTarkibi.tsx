/**
 * Buyurtma tarkibi va hisob — xaridor aniq NIMA olayotganini va pul QAYERGA ketganini ko'radi:
 *   • har tovar: rasm, nomi, tanlangan variant/o'lcham/rang, narx × soni (asl narx chizilgan);
 *   • hisob: tovarlar (asl narx) → chegirma → promo kod → yetkazish → JAMI → to'langan / qolgan;
 *   • «Hozir nima bo'lyapti» — holatga qarab bir qator tushuntirish.
 */
import React from "react";
import { View, StyleSheet, Image, TouchableOpacity, Alert } from "react-native";
import { Text } from "./Matn";
import { Ionicons } from "./Ikonka";
import { api, money } from "../api";
import { colors, radius, font } from "../theme";
import { Order, birlikYozuvi, toliqUrl } from "../types";

const YASHIL = "#16A34A";

/** Buyurtmadagi tovarni bosganda — o'sha tovar sahifasi (katalogdagi kabi to'liq) ochiladi. */
export async function tovarniOch(navigation: any, productId?: number) {
  if (!productId) return;
  const r = await api<any>(`/api/products/${productId}`);
  if (r.ok && r.data) navigation.navigate("Product", { product: r.data });
  else Alert.alert("Tovar", (r.data as any)?.detail || "Bu tovar endi sotuvda yo'q.");
}

export function Tovarlar({ o, navigation }: { o: Order; navigation?: any }) {
  return (
    <View style={{ gap: 10 }}>
      {(o.mahsulotlar || []).map((m: any, i: number) => {
        const rasm = toliqUrl(m.rasm_url);
        const tanlov = [m.variant, m.olcham, m.rang].filter(Boolean);
        const birlik = m.birlik && m.birlik !== "dona" ? ` ${birlikYozuvi(m.birlik)}` : " dona";
        const arzon = m.asl_narx != null && Number(m.asl_narx) > Number(m.narxi);
        return (
          <TouchableOpacity key={i} style={s.tovar} activeOpacity={0.7} disabled={!navigation || !m.product_id}
            onPress={() => tovarniOch(navigation, m.product_id)}>
            {rasm ? <Image source={{ uri: rasm }} style={s.rasm} />
              : <View style={[s.rasm, s.rasmYoq]}><Ionicons name="cube-outline" size={22} color={colors.textFaint} /></View>}
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.nomi} numberOfLines={2}>{m.nomi}</Text>
              {tanlov.length > 0 && (
                <View style={s.chiplar}>
                  {tanlov.map((t: string) => <View key={t} style={s.chip}><Text style={s.chipText}>{t}</Text></View>)}
                </View>
              )}
              <Text style={s.narxQator}>
                {money(m.narxi)} som × {m.soni}{birlik}
                {arzon ? <Text style={s.eski}>  {money(m.asl_narx)}</Text> : null}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 2 }}>
              <Text style={s.qatorJami}>{money(Math.round(Number(m.narxi) * Number(m.soni)))} som</Text>
              {!!navigation && !!m.product_id && <Text style={s.korish}>Ko'rish ›</Text>}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** `sotuvchi` — sotuvchi panelida: «tejadingiz» o'rniga xaridor qancha tejagani, to'lov holati sotuvchi tilida. */
export function Hisob({ o, sotuvchi }: { o: Order; sotuvchi?: boolean }) {
  const tovar = o.tovar_summa ?? (o.mahsulotlar || []).reduce((a: number, m: any) => a + Number(m.narxi) * Number(m.soni), 0);
  const asl = o.asl_summa ?? tovar;
  const chegirma = o.chegirma_summa ?? Math.max(0, asl - tovar);
  const promo = o.promo_summa || 0;
  const yetkazish = Number(o.yetkazish_narxi || 0);
  const tejash = chegirma + promo;
  const oldindan = Number(o.oldindan_summa || 0);
  const qoldiq = Number(o.qoldiq_summa || 0);
  const tolandi = o.tolov_holati === "tasdiqlandi";
  const chekBor = !!o.chek_rasm_url;
  const bekor = o.holat === "bekor_qilindi" || o.holat === "mijoz_rad_etdi";
  return (
    <View style={s.hisob}>
      <Qator a="Tovarlar narxi" b={`${money(asl)} som`} />
      {chegirma > 0 && <Qator a={`Tovar chegirmasi${asl > 0 ? ` (${Math.round((chegirma / asl) * 100)}%)` : ""}`} b={`−${money(Math.round(chegirma))} som`} yashil />}
      {promo > 0 && <Qator a={`🏷 Promo kod${o.promo_kod ? ` «${o.promo_kod}»` : ""}${o.promo_foiz ? ` — ${o.promo_foiz}% chegirma` : " chegirmasi"}`} b={`−${money(Math.round(promo))} som`} yashil />}
      {yetkazish > 0 && <Qator a="Yetkazib berish" b={`+${money(yetkazish)} som`} />}
      <View style={s.chiziq} />
      <Qator a="Jami" b={`${money(Number(o.jami_narx) + yetkazish)} som`} katta />
      {tejash > 0 && (
        <View style={s.tejash}><Text style={s.tejashText}>{sotuvchi ? `🏷 Xaridor ${money(Math.round(tejash))} som tejadi` : `🎉 Siz ${money(Math.round(tejash))} som tejadingiz`}</Text></View>
      )}
      <View style={s.chiziq} />
      <Qator a={qoldiq > 0 ? "Oldindan to'lov (50% + yetkazish)" : "To'lov (100% oldindan)"} b={`${money(oldindan)} som`} qalin />
      <Text style={[s.tolovHolat, { color: bekor ? colors.textMuted : tolandi ? YASHIL : chekBor ? colors.info : colors.warn }]}>
        {bekor ? (Number(o.qaytarilgan_summa || 0) > 0 ? `↩️ Qaytarildi: ${money(o.qaytarilgan_summa || 0)} som` : "Bekor qilingan")
          : tolandi ? (sotuvchi ? "✅ To'lov tasdiqlangan" : "✅ To'langan — sotuvchi tasdiqladi")
          : chekBor ? (sotuvchi ? "🔎 Chek keldi — tekshirib tasdiqlang" : "🔎 Chek yuborildi — sotuvchi tekshiryapti")
          : sotuvchi ? "⏳ Xaridor hali to'lamagan" : "⏳ Hali to'lanmagan — chek yuklang"}
      </Text>
      {qoldiq > 0 && <Qator a="Qo'liga olganda to'lanadi" b={`${money(qoldiq)} som`} qalin />}
    </View>
  );
}

function Qator({ a, b, yashil, katta, qalin }: { a: string; b: string; yashil?: boolean; katta?: boolean; qalin?: boolean }) {
  return (
    <View style={s.qator}>
      <Text style={[s.qa, (katta || qalin) && { color: colors.text, fontWeight: "800" }, katta && { fontSize: font.h3 }]}>{a}</Text>
      <Text style={[s.qb, yashil && { color: YASHIL }, (katta || qalin) && { fontWeight: "900" }, katta && { fontSize: font.h3 }]}>{b}</Text>
    </View>
  );
}

/** Holatga qarab bitta aniq jumla: hozir nima bo'lyapti va xaridor nima qilishi kerak. */
export function hozirgiHolat(o: Order): { ikon: string; matn: string; rang: string } {
  const h = o.holat;
  const punkt = o.yetkazish_turi !== "kuryer";
  if (h === "tolov_kutilmoqda") {
    return o.chek_rasm_url
      ? { ikon: "time-outline", matn: "Chek yuborildi. Sotuvchi to'lovni tekshiryapti — tasdiqlansa xabar keladi.", rang: colors.info }
      : { ikon: "card-outline", matn: "To'lovni o'tkazing va chek rasmini yuklang. 48 soatda yuklanmasa buyurtma bekor bo'ladi.", rang: colors.warn };
  }
  if (h === "yangi") return { ikon: "checkmark-circle-outline", matn: "To'lov tasdiqlandi. Sotuvchi buyurtmani qabul qilib, tayyorlashni boshlaydi.", rang: YASHIL };
  if (h === "tayyorlanmoqda") return { ikon: "construct-outline", matn: punkt ? "Buyurtmangiz tayyorlanmoqda. Tayyor bo'lgach «keling» xabari keladi." : "Buyurtmangiz tayyorlanmoqda, keyin kuryerga beriladi.", rang: YASHIL };
  if (h === "tayyor") return { ikon: "bag-check-outline", matn: "Tayyor! Olib ketish joyiga boring va pastdagi QR kodni ko'rsating.", rang: YASHIL };
  if (h === "yolda") return { ikon: "bicycle-outline", matn: "Kuryer yo'lda. Kodni kuryerga aytasiz.", rang: colors.info };
  if (h === "topshirildi") return { ikon: "happy-outline", matn: punkt ? "Buyurtmani oldingiz. Xaridingiz uchun rahmat!" : "Yetkazildi. Xaridingiz uchun rahmat!", rang: YASHIL };
  if (h === "mijoz_rad_etdi") return { ikon: "return-down-back-outline", matn: "Buyurtma rad etildi. To'langan summa qaytariladi.", rang: colors.sale };
  if (h === "bekor_qilindi") return { ikon: "close-circle-outline", matn: o.tolov_holati === "rad_etildi" ? "Sotuvchi chekni tasdiqlamadi — buyurtma bekor qilindi." : "Buyurtma bekor qilindi.", rang: colors.sale };
  return { ikon: "information-circle-outline", matn: h, rang: colors.textMuted };
}

/** Sotuvchi uchun: hozir SIZ nima qilishingiz kerak. */
export function sotuvchiHolati(o: Order & { yetkazish_rejimi?: string }): { ikon: string; matn: string; rang: string } {
  const h = o.holat;
  const punkt = o.yetkazish_turi !== "kuryer";
  const platforma = o.yetkazish_turi === "kuryer" && o.yetkazish_rejimi === "platforma";
  if (h === "tolov_kutilmoqda") {
    return o.chek_rasm_url
      ? { ikon: "alert-circle-outline", matn: "Chek keldi. Summani hisobingizdan tekshiring va tasdiqlang yoki rad eting.", rang: colors.warn }
      : { ikon: "time-outline", matn: "Xaridor hali to'lamagan — chek kelishi kutilmoqda. 48 soatda kelmasa bekor bo'ladi.", rang: colors.textMuted };
  }
  if (h === "yangi") return { ikon: "hand-left-outline", matn: "To'lov tasdiqlandi. Buyurtmani qabul qilib, tayyorlashni boshlang.", rang: colors.warn };
  if (h === "tayyorlanmoqda") return punkt
    ? { ikon: "construct-outline", matn: "Tayyorlang. Tayyor bo'lgach «Tayyor — mijozni chaqirish»ni bosing — xaridorga xabar boradi.", rang: colors.info }
    : { ikon: "construct-outline", matn: platforma ? "Tayyorlang — ARZON kuryeri olib ketadi." : "Tayyorlang va yetkazib bering.", rang: colors.info };
  if (h === "tayyor") return { ikon: "qr-code-outline", matn: "Xaridorga «keling» xabari ketdi. Kelganda QR kodini skaner qilib topshiring.", rang: YASHIL };
  if (h === "yolda") return { ikon: "bicycle-outline", matn: "Kuryer yo'lda.", rang: colors.info };
  if (h === "topshirildi") return { ikon: "checkmark-done-outline", matn: "Topshirildi. Buyurtma yakunlandi.", rang: YASHIL };
  if (h === "mijoz_rad_etdi") return { ikon: "return-down-back-outline", matn: "Xaridor rad etdi.", rang: colors.sale };
  if (h === "bekor_qilindi") return { ikon: "close-circle-outline", matn: o.tolov_holati === "rad_etildi" ? "Chekni rad etdingiz — buyurtma bekor qilindi." : "Buyurtma bekor qilindi.", rang: colors.sale };
  return { ikon: "information-circle-outline", matn: h, rang: colors.textMuted };
}

export function HozirgiHolat({ o, sotuvchi }: { o: Order; sotuvchi?: boolean }) {
  const x = sotuvchi ? sotuvchiHolati(o) : hozirgiHolat(o);
  return (
    <View style={[s.hozir, { borderColor: x.rang }]}>
      <Ionicons name={x.ikon as any} size={20} color={x.rang} />
      <Text style={s.hozirText}>{x.matn}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  tovar: { flexDirection: "row", alignItems: "center", gap: 10 },
  rasm: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.secondaryBg },
  rasmYoq: { alignItems: "center", justifyContent: "center" },
  nomi: { color: colors.text, fontWeight: "800", fontSize: font.body },
  chiplar: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  chip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.secondaryBg },
  chipText: { fontSize: 11, fontWeight: "700", color: colors.text },
  narxQator: { color: colors.textMuted, fontSize: font.small },
  eski: { textDecorationLine: "line-through", color: colors.textFaint },
  qatorJami: { color: colors.text, fontWeight: "900", fontSize: font.body },
  korish: { color: colors.info, fontWeight: "800", fontSize: 11 },
  hisob: { marginTop: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.bgSoft, gap: 2 },
  qator: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 3, gap: 8 },
  qa: { color: colors.textMuted, fontSize: font.small, flex: 1 },
  qb: { color: colors.text, fontWeight: "700" },
  chiziq: { height: 1, backgroundColor: colors.line, marginVertical: 6 },
  tejash: { alignSelf: "flex-start", marginTop: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "#E7F7EC" },
  tejashText: { color: YASHIL, fontWeight: "800", fontSize: font.small },
  tolovHolat: { fontSize: font.small, fontWeight: "700", marginTop: 2, marginBottom: 2 },
  hozir: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: radius.md, borderWidth: 1.5, backgroundColor: colors.bg },
  hozirText: { flex: 1, color: colors.text, fontWeight: "700", fontSize: font.small, lineHeight: 19 },
});
