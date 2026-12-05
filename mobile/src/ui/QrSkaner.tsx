/**
 * QR skaner (sotuvchi uchun): mijoz telefonidagi QR kodni kamera bilan o'qiydi.
 *  • Ilovada kamera moduli (expo-camera) bo'lsa — jonli skaner: kamerani tutsangiz o'zi o'qiydi.
 *  • Eski APK da modul yo'q — kamera bilan suratga olinadi, QR ni server o'qib beradi
 *    (POST /api/admin/qr-oqish). Shuning uchun OTA yangilanish bilan ham ishlaydi.
 * `onKod` ga QR matni (masalan «ARZON:AB12CD») qaytadi; backend uni o'zi ajratib oladi.
 */
import React, { useEffect, useRef, useState } from "react";
import { Modal, View, StyleSheet, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Text } from "./Matn";
import { Ionicons } from "./Ikonka";
import { API_URL, authHeader } from "../api";
import { colors, radius, font } from "../theme";

let Kamera: any = null;
try {
  // Native modul yo'q bo'lsa (eski APK) — surat orqali o'qiymiz. Avval tekshiramiz, keyin yuklaymiz.
  const core = require("expo-modules-core");
  const bor = core.requireOptionalNativeModule ? !!core.requireOptionalNativeModule("ExpoCamera") : true;
  Kamera = bor ? require("expo-camera") : null;
  if (!Kamera?.CameraView || !Kamera?.useCameraPermissions) Kamera = null;
} catch {
  Kamera = null;
}

export const jonliSkanerBor = !!Kamera;

/** Kamera bilan suratga olib, QR ni serverda o'qitadi. Topilmasa null. */
export async function suratdanQr(): Promise<string | null> {
  const ruxsat = await ImagePicker.requestCameraPermissionsAsync();
  if (!ruxsat.granted) { Alert.alert("Ruxsat kerak", "QR ni skaner qilish uchun kameraga ruxsat bering."); return null; }
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.6 });
  const a = !r.canceled && r.assets?.[0];
  if (!a) return null;
  const fd = new FormData();
  fd.append("rasm", { uri: a.uri, name: a.fileName || "qr.jpg", type: a.mimeType || "image/jpeg" } as any);
  try {
    const res = await fetch(`${API_URL}/api/admin/qr-oqish`, { method: "POST", headers: { ...authHeader() }, body: fd });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.matn) return String(data.matn);
    Alert.alert("QR o'qilmadi", data?.detail || "Qaytadan, yaqinroqdan suratga oling.");
  } catch {
    Alert.alert("QR o'qilmadi", "Serverga ulanib bo'lmadi.");
  }
  return null;
}

type Props = { visible: boolean; onClose: () => void; onKod: (matn: string) => void; sarlavha?: string };

/** Skaner tugmasi bosilganda: jonli skaner bo'lsa — modal, bo'lmasa — darhol kamera (surat). */
export function QrSkaner({ visible, onClose, onKod, sarlavha }: Props) {
  const [band, setBand] = useState(false);
  useEffect(() => {
    if (!visible || Kamera) return;
    let tirik = true;
    setBand(true);
    suratdanQr().then((m) => { if (!tirik) return; setBand(false); onClose(); if (m) onKod(m); });
    return () => { tirik = false; };
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!Kamera) {
    return band ? (
      <Modal transparent visible animationType="fade">
        <View style={s.yuklash}><ActivityIndicator color="#fff" size="large" /><Text style={s.yuklashMatn}>QR o'qilmoqda…</Text></View>
      </Modal>
    ) : null;
  }
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible && <JonliSkaner onClose={onClose} onKod={onKod} sarlavha={sarlavha} />}
    </Modal>
  );
}

function JonliSkaner({ onClose, onKod, sarlavha }: Omit<Props, "visible">) {
  const [ruxsat, soraRuxsat] = Kamera.useCameraPermissions();
  const [chiroq, setChiroq] = useState(false);
  const olindi = useRef(false);
  const CameraView = Kamera.CameraView;

  useEffect(() => { if (ruxsat && !ruxsat.granted && ruxsat.canAskAgain) soraRuxsat(); }, [ruxsat?.granted]); // eslint-disable-line

  if (!ruxsat) return <View style={s.qora} />;
  if (!ruxsat.granted) {
    return (
      <View style={[s.qora, { alignItems: "center", justifyContent: "center", padding: 32, gap: 14 }]}>
        <Ionicons name="camera-outline" size={48} color="#fff" />
        <Text style={s.oq}>QR ni o'qish uchun kameraga ruxsat bering.</Text>
        <TouchableOpacity style={s.tugma} onPress={soraRuxsat}><Text style={s.tugmaMatn}>Ruxsat berish</Text></TouchableOpacity>
        <TouchableOpacity onPress={onClose}><Text style={[s.oq, { opacity: 0.7 }]}>Bekor qilish</Text></TouchableOpacity>
      </View>
    );
  }
  return (
    <View style={s.qora}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={chiroq}
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={(e: { data?: string }) => {
          if (olindi.current || !e?.data) return;
          olindi.current = true;
          onClose();
          onKod(String(e.data));
        }} />
      <View style={s.ustki}>
        <TouchableOpacity onPress={onClose} hitSlop={12}><Ionicons name="close" size={30} color="#fff" /></TouchableOpacity>
        <Text style={s.sarlavha}>{sarlavha || "Mijozning QR kodini ramkaga tuting"}</Text>
        <TouchableOpacity onPress={() => setChiroq((v) => !v)} hitSlop={12}>
          <Ionicons name={chiroq ? "flash" : "flash-outline"} size={26} color="#fff" />
        </TouchableOpacity>
      </View>
      <View pointerEvents="none" style={s.ramkaJoy}><View style={s.ramka} /></View>
    </View>
  );
}

const s = StyleSheet.create({
  qora: { flex: 1, backgroundColor: "#000" },
  ustki: { position: "absolute", top: 48, left: 16, right: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  sarlavha: { flex: 1, color: "#fff", fontWeight: "800", fontSize: font.body, textAlign: "center" },
  ramkaJoy: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  ramka: { width: 250, height: 250, borderRadius: 24, borderWidth: 4, borderColor: colors.brand },
  oq: { color: "#fff", textAlign: "center", fontSize: font.body },
  tugma: { backgroundColor: colors.brand, paddingHorizontal: 22, height: 46, borderRadius: radius.md, justifyContent: "center" },
  tugmaMatn: { color: "#fff", fontWeight: "800" },
  yuklash: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", gap: 12 },
  yuklashMatn: { color: "#fff", fontWeight: "700" },
});
