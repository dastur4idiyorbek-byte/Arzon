/**
 * Buyurtma yo'li — gorizontal diagramma: aylana — chiziq — aylana — … — oxirida to'rtburchak.
 * Bajarilgan qadam yashil (ichida ✓), hali bo'lmagani kulrang (ichi bo'sh).
 *   Punktdan olish:  ● Buyurtma ── ● Tasdiqlandi ── ■ Qabul qilindi
 *   Yetkazib berish: ● Buyurtma ── ● Tasdiqlandi ── ● Tayyorlanmoqda ── ● Yo'lda ── ■ Yetkazildi
 * Bekor bo'lsa — navbatdagi qadam o'rnida qizil ✕. Ostida qisqa vaqt (5-dek, 23:40).
 */
import React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "./Matn";
import { Ionicons } from "./Ikonka";
import { colors } from "../theme";
import { Order } from "../types";

const YASHIL = "#16A34A";
const KULRANG = "#D0D4DA";
const QIZIL = "#E11D2E";
const OYLAR = ["yan", "fev", "mar", "apr", "may", "iyun", "iyul", "avg", "sen", "okt", "noy", "dek"];

export function qisqaVaqt(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const bugun = new Date();
  const kun = d.toDateString() === bugun.toDateString() ? "bugun" : `${d.getDate()}-${OYLAR[d.getMonth()]}`;
  return `${kun}, ${hh}:${mm}`;
}

type Qadam = { nomi: string; bajarildi: boolean; kvadrat?: boolean; vaqt?: string; xato?: boolean; jarayon?: boolean };

export function qadamlar(o: Order): Qadam[] {
  const t = o.tarix || {};
  const h = o.holat;
  const tolandi = o.tolov_holati === "tasdiqlandi";
  const kuryer = o.yetkazish_turi === "kuryer";
  const olindi = h === "topshirildi";
  const tasdiqVaqt = t.tasdiqlandi || t.yangi;
  const q: Qadam[] = kuryer ? [
    { nomi: "Buyurtma", bajarildi: true, vaqt: o.yaratilgan_vaqt || t.tolov_kutilmoqda },
    { nomi: tolandi ? "Tasdiqlandi" : "Tasdiqlash", bajarildi: tolandi, vaqt: tasdiqVaqt },
    { nomi: "Tayyorlanmoqda", bajarildi: ["tayyorlanmoqda", "tayyor", "yolda", "topshirildi"].includes(h), vaqt: t.tayyorlanmoqda },
    { nomi: "Yo'lda", bajarildi: ["yolda", "topshirildi"].includes(h), vaqt: t.yolda },
    { nomi: olindi ? "Yetkazildi" : "Yetkazish", bajarildi: olindi, kvadrat: true, vaqt: t.topshirildi },
  ] : [
    { nomi: "Buyurtma", bajarildi: true, vaqt: o.yaratilgan_vaqt || t.tolov_kutilmoqda },
    { nomi: tolandi ? "Tasdiqlandi" : "Tasdiqlash", bajarildi: tolandi, vaqt: tasdiqVaqt },
    { nomi: olindi ? "Qabul qilindi" : "Qabul qilish", bajarildi: olindi, kvadrat: true, vaqt: t.topshirildi,
      jarayon: ["tayyorlanmoqda", "tayyor"].includes(h) },
  ];
  if (h === "bekor_qilindi" || h === "mijoz_rad_etdi") {
    const i = q.findIndex((x) => !x.bajarildi);
    const joy = i < 0 ? q.length - 1 : i;
    return [...q.slice(0, joy), { nomi: h === "bekor_qilindi" ? "Bekor qilindi" : "Rad etildi", bajarildi: false, xato: true,
      kvadrat: true, vaqt: t[h] }];
  }
  return q;
}

export function BuyurtmaYoli({ o }: { o: Order }) {
  const q = qadamlar(o);
  return (
    <View style={s.qator}>
      {q.map((x, i) => {
        const keyingi = q[i + 1];
        const chap = i === 0 ? "transparent" : x.bajarildi || x.xato ? (x.xato ? QIZIL : YASHIL) : x.jarayon ? YASHIL : KULRANG;
        const ong = !keyingi ? "transparent" : keyingi.bajarildi ? YASHIL : keyingi.xato ? QIZIL : keyingi.jarayon ? YASHIL : KULRANG;
        const rang = x.xato ? QIZIL : x.bajarildi ? YASHIL : KULRANG;
        return (
          <View key={i} style={s.qadam}>
            <View style={s.chiziqQator}>
              <View style={[s.chiziq, { backgroundColor: chap }, x.jarayon && !x.bajarildi && s.yarim]} />
              <View style={[x.kvadrat ? s.kvadrat : s.aylana, { borderColor: rang },
                (x.bajarildi || x.xato) && { backgroundColor: rang }]}>
                {x.xato ? <Ionicons name="close" size={16} color="#fff" />
                  : x.bajarildi ? <Ionicons name={x.kvadrat ? "bag-check" : "checkmark"} size={15} color="#fff" />
                  : x.jarayon ? <View style={s.nuqta} /> : null}
              </View>
              <View style={[s.chiziq, { backgroundColor: ong }]} />
            </View>
            <Text style={[s.nomi, (x.bajarildi || x.xato) && { color: x.xato ? QIZIL : colors.text, fontWeight: "800" }]}
              numberOfLines={2}>{x.nomi}</Text>
            {!!x.vaqt && (x.bajarildi || x.xato) && <Text style={s.vaqt}>{qisqaVaqt(x.vaqt)}</Text>}
            {x.jarayon && !x.bajarildi && <Text style={[s.vaqt, { color: YASHIL }]}>{o.holat === "tayyor" ? "Tayyor" : "Tayyorlanmoqda"}</Text>}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  qator: { flexDirection: "row", paddingVertical: 6 },
  qadam: { flex: 1, alignItems: "center" },
  chiziqQator: { flexDirection: "row", alignItems: "center", alignSelf: "stretch" },
  chiziq: { flex: 1, height: 3, borderRadius: 2 },
  yarim: { opacity: 0.45 },
  aylana: { width: 26, height: 26, borderRadius: 13, borderWidth: 2.5, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  kvadrat: { width: 26, height: 26, borderRadius: 6, borderWidth: 2.5, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  nuqta: { width: 8, height: 8, borderRadius: 4, backgroundColor: YASHIL },
  nomi: { marginTop: 6, fontSize: 11.5, color: colors.textMuted, fontWeight: "600", textAlign: "center", paddingHorizontal: 2 },
  vaqt: { fontSize: 10, color: colors.textFaint, marginTop: 1, textAlign: "center" },
});
