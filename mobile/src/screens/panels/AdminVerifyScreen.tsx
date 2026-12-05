/**
 * QR / kod tekshirish (punktda topshirish): mijoz telefonidagi QR ni kamera bilan skaner qilasiz —
 * buyurtma darhol ochiladi, «Tovarni topshirdim» bilan yakunlanadi. QR o'qilmasa — kodni qo'lda yozish.
 * Backend: POST /api/admin/stores/{id}/verify-code (6 belgili kod yoki «ARZON:KOD»),
 *          POST /api/admin/orders/{id}/delivered.
 */
import React, { useState } from "react";
import { StyleSheet, Alert, View, TouchableOpacity } from "react-native";
import { Text } from "../../ui/Matn";
import { Ionicons } from "../../ui/Ikonka";
import { api, money, xatoMatni } from "../../api";
import { colors, font, radius } from "../../theme";
import { callPhone } from "../../maps";
import { Screen, Card, Field, Btn } from "./PanelUI";
import { Input, PrimaryButton, Badge } from "../../ui/Form";
import { QrSkaner, jonliSkanerBor } from "../../ui/QrSkaner";
import { HOLAT } from "../OrdersScreen";
import { qatorMatni } from "../../types";

export default function AdminVerifyScreen({ route }: any) {
  const { storeId } = route.params;
  const [kod, setKod] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any>(null);
  const [skaner, setSkaner] = useState(false);
  const [qolda, setQolda] = useState(false);

  async function tekshir(matn = kod) {
    if (!matn.trim()) return Alert.alert("Kod", "Mijoz kodini kiriting.");
    setBusy(true);
    setRes(null);
    const r = await api(`/api/admin/stores/${storeId}/verify-code`, { method: "POST", body: { kod: matn.trim() } });
    setBusy(false);
    if (r.ok) setRes(r.data);
    else Alert.alert(/ARZON-SOVGA:/i.test(matn) ? "Bu sovg'a kodi" : "Topilmadi",
      /ARZON-SOVGA:/i.test(matn) ? "Bu QR — sovg'a aksiyasi kodi. Uni «🎁 Aksiya» bo'limida tekshiring." : xatoMatni(r.status, r.data));
  }

  async function topshir() {
    setBusy(true);
    const r = await api(`/api/admin/orders/${res.id}/delivered`, { method: "POST" });
    setBusy(false);
    if (r.ok) { Alert.alert("✅ Topshirildi", `Buyurtma #${res.id} topshirildi.`); setRes(null); setKod(""); }
    else Alert.alert("Xatolik", xatoMatni(r.status, r.data));
  }

  const topshirsaBoladi = res && ["tayyorlanmoqda", "tayyor", "yolda"].includes(res.holat) && res.yetkazish_turi !== "kuryer";
  const holat = res ? HOLAT[res.holat] || { t: res.holat, tone: "info" as const } : null;

  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <TouchableOpacity style={s.skanBtn} activeOpacity={0.85} onPress={() => setSkaner(true)} disabled={busy}>
        <Ionicons name="qr-code-outline" size={44} color="#fff" />
        <Text style={s.skanMatn}>QR kodni skaner qilish</Text>
        <Text style={s.skanIzoh}>{jonliSkanerBor ? "Kamerani mijoz telefonidagi QR ga tuting" : "Mijoz telefonidagi QR ni suratga oling"}</Text>
      </TouchableOpacity>

      {!qolda ? (
        <TouchableOpacity onPress={() => setQolda(true)} style={{ alignSelf: "center", padding: 10 }}>
          <Text style={s.link}>⌨️ Kodni qo'lda yozish</Text>
        </TouchableOpacity>
      ) : (
        <Card>
          <Input label="Mijoz kodi" value={kod} onChangeText={(t) => setKod(t.toUpperCase())} autoCapitalize="characters" placeholder="Masalan: A1B2C3" />
          <PrimaryButton label="Tekshirish" onPress={() => tekshir()} busy={busy} tone="store" />
        </Card>
      )}

      {res && (
        <Card>
          <View style={s.bosh}>
            <Text style={s.h}>Buyurtma #{res.id}</Text>
            {!!holat && <Badge text={holat.t} tone={holat.tone} />}
          </View>
          <Field label="Mijoz" value={res.mijoz_ism || "—"} />
          <Field label="Jami" value={`${money(res.jami_narx)} so'm`} />
          {Number(res.qoldiq_summa || 0) > 0
            ? <Field label="Qo'liga borganda to'lanadi" value={`${money(res.qoldiq_summa)} so'm`} />
            : <Field label="To'lov" value="✅ To'liq to'langan" />}
          {(res.mahsulotlar || []).map((m: any, i: number) => (
            <Text key={i} style={s.item}>• {qatorMatni(m)}</Text>
          ))}
          {!!res.mijoz_tel && <Btn label="📞 Mijozga qo'ng'iroq" tone="ghost" onPress={() => callPhone(res.mijoz_tel)} style={{ marginTop: 10 }} />}
          {topshirsaBoladi
            ? <Btn label="✅ Tovarni topshirdim" tone="store" onPress={topshir} disabled={busy} style={{ marginTop: 10 }} />
            : <Text style={s.hint}>{res.holat === "topshirildi" ? "Bu buyurtma allaqachon topshirilgan."
                : res.holat === "yangi" ? "Avval «Buyurtmalar» bo'limida buyurtmani qabul qiling."
                : `Bu buyurtmani hozir topshirib bo'lmaydi (${holat?.t || res.holat}).`}</Text>}
        </Card>
      )}

      <QrSkaner visible={skaner} onClose={() => setSkaner(false)} onKod={(m) => { setKod(m.replace(/^ARZON(-SOVGA)?:/i, "").toUpperCase()); tekshir(m); }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  skanBtn: { backgroundColor: colors.store, borderRadius: radius.lg, paddingVertical: 26, alignItems: "center", gap: 6, marginBottom: 6 },
  skanMatn: { color: "#fff", fontWeight: "900", fontSize: font.h2 },
  skanIzoh: { color: "rgba(255,255,255,0.85)", fontSize: font.small },
  link: { color: colors.info, fontWeight: "800" },
  bosh: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8, gap: 8 },
  h: { fontSize: font.h2, fontWeight: "800", color: colors.text },
  item: { color: colors.text, marginTop: 4 },
  hint: { color: colors.textMuted, fontSize: font.small, marginTop: 10, textAlign: "center" },
});
