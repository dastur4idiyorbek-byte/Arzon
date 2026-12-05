/**
 * Ilova ochilish animatsiyasi (oddiy aylanuvchi «zagruzka» o'rniga) — logotipimiz asosida:
 *   1) savatli belgi chapdan tezlik chiziqlari bilan «yugurib» kiradi va tormoz berib to'xtaydi;
 *   2) ARZON yozuvi ko'tarilib chiqadi, ostidan «ONLAYN SAVDO»;
 *   3) server uyg'onguncha: belgi sekin tebranadi, pastda kichik savatcha yo'lakda yuradi,
 *      matnlar navbat bilan almashadi (birinchi ochilish 30–60 soniya bo'lishi mumkin).
 * `tayyor` true bo'lgach yumshoq so'nib yo'qoladi va `onTugadi` chaqiriladi.
 */
import React, { useEffect, useRef, useState } from "react";
import { View, StyleSheet, Animated, Easing, Image, useWindowDimensions } from "react-native";
import { Text } from "./Matn";
import { Ionicons } from "./Ikonka";
import { colors } from "../theme";

const BREND = "#FF6A00";
const MATNLAR: [number, string][] = [
  [3, "Do'konlar ochilmoqda…"],
  [8, "Tovarlar javonlarga terilmoqda…"],
  [15, "Server uyg'onmoqda — birinchi ochilishda 30–60 soniya olishi mumkin"],
  [35, "Yana ozgina… savatchangiz yo'lda 🛒"],
  [60, "Internet sekin bo'lishi mumkin. Biroz kuting…"],
];
const YOLAK = 170;

export function UygonishEkrani({ tayyor, onTugadi }: { tayyor: boolean; onTugadi: () => void }) {
  const { width } = useWindowDimensions();
  const belgi = Math.min(220, width * 0.5);

  const kirish = useRef(new Animated.Value(0)).current;   // 0 → 1: belgi chapdan keladi
  const tormoz = useRef(new Animated.Value(0)).current;   // to'xtaganda engashib-tiklanish
  const yozuv = useRef(new Animated.Value(0)).current;
  const shior = useRef(new Animated.Value(0)).current;
  const tebranish = useRef(new Animated.Value(0)).current;
  const savatcha = useRef(new Animated.Value(0)).current;
  const chiqish = useRef(new Animated.Value(0)).current;
  const [soniya, setSoniya] = useState(0);
  const [kirdi, setKirdi] = useState(false);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(kirish, { toValue: 1, duration: 720, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.parallel([
        Animated.sequence([
          Animated.timing(tormoz, { toValue: 1, duration: 120, useNativeDriver: true }),
          Animated.spring(tormoz, { toValue: 0, friction: 4, tension: 120, useNativeDriver: true }),
        ]),
        Animated.spring(yozuv, { toValue: 1, friction: 7, tension: 60, delay: 80, useNativeDriver: true }),
        Animated.timing(shior, { toValue: 1, duration: 420, delay: 320, useNativeDriver: true }),
      ]),
    ]).start(() => setKirdi(true));

    const t = setInterval(() => setSoniya((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Kutish davri: belgi tebranadi, savatcha yo'lakda yuradi.
  useEffect(() => {
    if (!kirdi) return;
    const a = Animated.loop(Animated.sequence([
      Animated.timing(tebranish, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(tebranish, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    const b = Animated.loop(Animated.timing(savatcha, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    a.start(); b.start();
    return () => { a.stop(); b.stop(); };
  }, [kirdi]);

  // Tayyor + kirish animatsiyasi tugagan → so'nib chiqib ketadi.
  useEffect(() => {
    if (!tayyor || !kirdi) return;
    Animated.timing(chiqish, { toValue: 1, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(onTugadi);
  }, [tayyor, kirdi]);

  const matn = [...MATNLAR].reverse().find(([s]) => soniya >= s)?.[1];

  const belgiX = kirish.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] });
  const belgiQiya = Animated.add(
    kirish.interpolate({ inputRange: [0, 0.85, 1], outputRange: [-8, -8, 0] }),
    tormoz.interpolate({ inputRange: [0, 1], outputRange: [0, 7] }),
  ).interpolate({ inputRange: [-10, 10], outputRange: ["-10deg", "10deg"] });
  const chiziq = kirish.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] });
  const tebranY = tebranish.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });

  return (
    <Animated.View pointerEvents={tayyor ? "none" : "auto"} style={[StyleSheet.absoluteFill, s.fon, {
      opacity: chiqish.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
      transform: [{ scale: chiqish.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }],
    }]}>
      <View style={s.markaz}>
        <Animated.View style={{ transform: [{ translateX: belgiX }, { translateY: tebranY }, { rotate: belgiQiya }] }}>
          {/* Tezlik chiziqlari — belgi yugurib kelayotganda ortida */}
          <Animated.View style={[s.chiziqlar, { right: belgi * 0.92, top: belgi * 0.42, opacity: chiziq }]}>
            <View style={[s.chiziq, { width: 70 }]} />
            <View style={[s.chiziq, { width: 110, marginLeft: -30 }]} />
            <View style={[s.chiziq, { width: 54 }]} />
          </Animated.View>
          <Image source={require("../../assets/logo-mark.png")} style={{ width: belgi, height: belgi * (532 / 600) }} resizeMode="contain" />
        </Animated.View>

        <Animated.Image source={require("../../assets/logo-word.png")} resizeMode="contain"
          style={{ width: belgi * 1.15, height: belgi * 1.15 * (141 / 700), marginTop: 18, opacity: yozuv,
            transform: [{ translateY: yozuv.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
              { scale: yozuv.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }} />
        <Animated.Image source={require("../../assets/logo-tag.png")} resizeMode="contain"
          style={{ width: belgi * 1.1, height: belgi * 1.1 * (51 / 700), marginTop: 10, opacity: shior }} />
      </View>

      <Animated.View style={[s.past, { opacity: shior }]}>
        <View style={s.yolak}>
          <View style={s.yolakChiziq} />
          <Animated.View style={{ position: "absolute", top: -11, transform: [
            { translateX: savatcha.interpolate({ inputRange: [0, 1], outputRange: [-12, YOLAK - 12] }) }] }}>
            <Ionicons name="cart" size={22} color={BREND} />
          </Animated.View>
        </View>
        <Text style={s.matn}>{matn || " "}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  fon: { backgroundColor: colors.bg, zIndex: 100, elevation: 100 },
  markaz: { flex: 1, alignItems: "center", justifyContent: "center" },
  chiziqlar: { position: "absolute", gap: 12, alignItems: "flex-end" },
  chiziq: { height: 10, borderRadius: 5, backgroundColor: BREND, opacity: 0.85 },
  past: { position: "absolute", left: 0, right: 0, bottom: 70, alignItems: "center", paddingHorizontal: 32 },
  yolak: { width: YOLAK, height: 22, justifyContent: "flex-end" },
  yolakChiziq: { height: 2, borderRadius: 1, backgroundColor: colors.line },
  matn: { marginTop: 14, color: colors.textMuted, fontSize: 13, fontWeight: "600", textAlign: "center", minHeight: 36 },
});
