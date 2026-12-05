/**
 * QR kod — SVG kutubxonasiz, oddiy View lar bilan chiziladi (OTA bilan ham ishlaydi).
 * Har qatordagi ketma-ket qora katakchalar bitta View ga birlashtiriladi — elementlar soni kam.
 */
import React, { useMemo } from "react";
import { View } from "react-native";
import qrcode from "qrcode-generator";

export function QrKod({ matn, olcham = 180, rang = "#0F1115", fon = "#FFFFFF" }:
  { matn: string; olcham?: number; rang?: string; fon?: string }) {
  const qatorlar = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(matn);
    qr.make();
    const n = qr.getModuleCount();
    const out: { y: number; x: number; w: number }[][] = [];
    for (let r = 0; r < n; r++) {
      const q: { y: number; x: number; w: number }[] = [];
      let c = 0;
      while (c < n) {
        if (!qr.isDark(r, c)) { c++; continue; }
        const bosh = c;
        while (c < n && qr.isDark(r, c)) c++;
        q.push({ y: r, x: bosh, w: c - bosh });
      }
      out.push(q);
    }
    return { n, out };
  }, [matn]);

  const chet = 2; // atrofdagi oq hoshiya (katakchada) — skaner uchun kerak
  const k = olcham / (qatorlar.n + chet * 2);
  return (
    <View style={{ width: olcham, height: olcham, backgroundColor: fon, borderRadius: 12 }}>
      {qatorlar.out.map((q, i) => q.map((b) => (
        <View key={`${i}-${b.x}`} style={{ position: "absolute", backgroundColor: rang,
          left: (b.x + chet) * k, top: (b.y + chet) * k, width: b.w * k + 0.5, height: k + 0.5 }} />
      )))}
    </View>
  );
}
