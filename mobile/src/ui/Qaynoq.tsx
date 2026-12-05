/**
 * 🔥 Qaynoq chegirma ko'rinishlari.
 *   QaynoqBanner — tovar sahifasida asosiy rasm ustida katta qizil blok: eski narx chizilgan,
 *                  ostida yangi narx, foiz va tugashiga qolgan vaqt (har soniyada).
 *   QaynoqLenta  — kartochka rasmi ustida ixcham qizil lenta + taymer.
 */
import React, { useEffect, useState } from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "./Matn";
import { money } from "../api";
import { Product } from "../types";

export const QIZIL = "#E11D2E";
export const QIZIL_TUQ = "#B5121F";

export function qaynoqFaol(p: Pick<Product, "qaynoq_foizi" | "qaynoq_tugash">, hozir = Date.now()): boolean {
  return !!p.qaynoq_foizi && !!p.qaynoq_tugash && new Date(p.qaynoq_tugash).getTime() > hozir;
}

/** Tugashiga qolgan vaqt: «2 kun 05:12:09» yoki «05:12:09»; tugagan bo'lsa null. Har soniyada yangilanadi. */
export function useQolganVaqt(tugash?: string | null): string | null {
  const hisobla = () => {
    if (!tugash) return null;
    const ms = new Date(tugash).getTime() - Date.now();
    if (isNaN(ms) || ms <= 0) return null;
    const kun = Math.floor(ms / 86400000);
    const ikki = (n: number) => String(n).padStart(2, "0");
    const vaqt = `${ikki(Math.floor((ms % 86400000) / 3600000))}:${ikki(Math.floor((ms % 3600000) / 60000))}:${ikki(Math.floor((ms % 60000) / 1000))}`;
    return kun > 0 ? `${kun} kun ${vaqt}` : vaqt;
  };
  const [matn, setMatn] = useState(hisobla);
  useEffect(() => {
    setMatn(hisobla());
    if (!tugash) return;
    const t = setInterval(() => setMatn(hisobla()), 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tugash]);
  return matn;
}

export function QaynoqBanner({ p, sotuv }: { p: Product; sotuv: number }) {
  const qolgan = useQolganVaqt(p.qaynoq_tugash);
  if (!qolgan) return null;
  const foiz = p.umumiy_foiz || p.qaynoq_foizi || 0;
  return (
    <View style={s.banner}>
      <View style={s.bannerTepa}>
        <Text style={s.bannerSarlavha}>🔥 QAYNOQ NARX</Text>
        <View style={s.foiz}><Text style={s.foizText}>−{foiz}%</Text></View>
      </View>
      <Text style={s.eski}>{money(p.narxi)} som</Text>
      <View style={s.yangiQator}>
        <Text style={s.yangi}>{money(sotuv)}</Text>
        <Text style={s.som}>som</Text>
      </View>
      <View style={s.taymer}>
        <Text style={s.taymerText}>⏱ Tugashiga: {qolgan}</Text>
      </View>
    </View>
  );
}

export function QaynoqLenta({ p }: { p: Product }) {
  const qolgan = useQolganVaqt(p.qaynoq_tugash);
  if (!qolgan) return null;
  return (
    <>
      <View style={s.lenta}><Text style={s.lentaText}>🔥 −{p.umumiy_foiz || p.qaynoq_foizi}%</Text></View>
      <View style={s.lentaTaymer}><Text style={s.lentaTaymerText} numberOfLines={1}>⏱ {qolgan}</Text></View>
    </>
  );
}

const s = StyleSheet.create({
  banner: {
    position: "absolute", left: 14, right: 14, bottom: 38,
    backgroundColor: QIZIL, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12,
    borderWidth: 2, borderColor: "rgba(255,255,255,0.85)",
    shadowColor: QIZIL_TUQ, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
  bannerTepa: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  bannerSarlavha: { color: "#fff", fontWeight: "900", fontSize: 15, letterSpacing: 1 },
  foiz: { backgroundColor: "#fff", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 },
  foizText: { color: QIZIL, fontWeight: "900", fontSize: 18 },
  eski: { color: "rgba(255,255,255,0.8)", fontSize: 15, fontWeight: "700", textDecorationLine: "line-through", marginTop: 6 },
  yangiQator: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  yangi: { color: "#fff", fontSize: 34, fontWeight: "900", letterSpacing: -0.8 },
  som: { color: "#fff", fontSize: 15, fontWeight: "800" },
  taymer: { alignSelf: "flex-start", marginTop: 6, backgroundColor: QIZIL_TUQ, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  taymerText: { color: "#fff", fontWeight: "800", fontSize: 13, fontVariant: ["tabular-nums"] },

  lenta: { position: "absolute", left: 0, top: 10, backgroundColor: QIZIL, paddingLeft: 8, paddingRight: 10, paddingVertical: 4, borderTopRightRadius: 10, borderBottomRightRadius: 10 },
  lentaText: { color: "#fff", fontWeight: "900", fontSize: 12.5 },
  lentaTaymer: { position: "absolute", left: 6, right: 6, bottom: 6, backgroundColor: "rgba(181,18,31,0.92)", borderRadius: 8, paddingVertical: 3, alignItems: "center" },
  lentaTaymerText: { color: "#fff", fontWeight: "800", fontSize: 11, fontVariant: ["tabular-nums"] },
});
