/**
 * ARZON stikerli matn: react-native `Text` o'rnini bosadi. Matn ichidagi emojilar (✅ ⏳ 🔑 🛒 …)
 * assets/emoji dagi brend uslubidagi rasm bilan almashtiriladi; rasmi yo'q emojilar o'zgarmaydi.
 * O'lchami matn shrifti (fontSize) ga moslanadi. Alert / TextInput / bildirishnomalarda tizim emojisi qoladi.
 */
import React, { createContext, forwardRef, useContext } from "react";
import { Image, StyleSheet, Text as RNText, TextProps } from "react-native";
import { EMOJILAR } from "./rasmManbalari";

const BELGILAR = Object.keys(EMOJILAR);
const QIDIRUV = BELGILAR.length
  ? new RegExp(`(${BELGILAR.map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\uFE0F?`, "g")
  : null;

function almashtir(matn: string, olcham: number, kalit: string): React.ReactNode {
  if (!QIDIRUV || !matn) return matn;
  QIDIRUV.lastIndex = 0;
  if (!QIDIRUV.test(matn)) return matn;
  QIDIRUV.lastIndex = 0;
  const natija: React.ReactNode[] = [];
  let oxirgi = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = QIDIRUV.exec(matn))) {
    if (m.index > oxirgi) natija.push(matn.slice(oxirgi, m.index));
    natija.push(
      <Image key={`${kalit}-${i++}`} source={EMOJILAR[m[1]]} resizeMode="contain"
        style={{ width: olcham, height: olcham }} />
    );
    oxirgi = m.index + m[0].length;
  }
  if (oxirgi < matn.length) natija.push(matn.slice(oxirgi));
  return natija;
}

function bolalar(children: React.ReactNode, olcham: number): React.ReactNode {
  return React.Children.map(children, (c, idx) =>
    typeof c === "string" ? almashtir(c, olcham, String(idx)) : c,
  );
}

// Ichma-ich <Text> da shrift o'lchami tashqi matndan meros bo'ladi — emoji ham shunga moslanadi.
const ShriftCtx = createContext(14);

export const Text = forwardRef<RNText, TextProps>(function Matn({ children, style, ...rest }, ref) {
  const meros = useContext(ShriftCtx);
  const shrift = (StyleSheet.flatten(style) as any)?.fontSize ?? meros;
  return (
    <ShriftCtx.Provider value={shrift}>
      <RNText ref={ref} style={style} {...rest}>
        {bolalar(children, Math.round(shrift * 1.2))}
      </RNText>
    </ShriftCtx.Provider>
  );
});
