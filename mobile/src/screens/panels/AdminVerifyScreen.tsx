/**
 * Punktda kod tekshirish: mijoz buyurtma kodini aytadi, sotuvchi tekshiradi va tovarni topshiradi.
 * Backend: POST /api/admin/stores/{id}/verify-code, POST /api/admin/orders/{id}/delivered.
 */
import React, { useState } from "react";
import { StyleSheet, Alert } from "react-native";
import { Text } from "../../ui/Matn";
import { api, money, xatoMatni } from "../../api";
import { colors, font } from "../../theme";
import { callPhone } from "../../maps";
import { Screen, Card, Field, Btn } from "./PanelUI";
import { Input, PrimaryButton, Badge } from "../../ui/Form";

export default function AdminVerifyScreen({ route }: any) {
  const { storeId } = route.params;
  const [kod, setKod] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any>(null);

  async function tekshir() {
    if (!kod.trim()) return Alert.alert("Kod", "Mijoz kodini kiriting.");
    setBusy(true);
    setRes(null);
    const r = await api(`/api/admin/stores/${storeId}/verify-code`, { method: "POST", body: { kod: kod.trim() } });
    setBusy(false);
    if (r.ok) setRes(r.data);
    else Alert.alert("Topilmadi", xatoMatni(r.status, r.data));
  }

  async function topshir() {
    setBusy(true);
    const r = await api(`/api/admin/orders/${res.id}/delivered`, { method: "POST" });
    setBusy(false);
    if (r.ok) { Alert.alert("✅ Topshirildi", `Buyurtma #${res.id} topshirildi.`); setRes(null); setKod(""); }
    else Alert.alert("Xatolik", xatoMatni(r.status, r.data));
  }

  const topshirsaBoladi = res && (res.holat === "tayyorlanmoqda" || res.holat === "yolda") && res.yetkazish_turi !== "kuryer";

  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <Card>
        <Text style={s.h}>🔑 Buyurtma kodini tekshirish</Text>
        <Input label="Mijoz kodi" value={kod} onChangeText={(t) => setKod(t.toUpperCase())} autoCapitalize="characters" placeholder="Masalan: A1B2C3" />
        <PrimaryButton label="Tekshirish" onPress={tekshir} busy={busy} tone="store" />
      </Card>

      {res && (
        <Card>
          <Text style={s.h}>Buyurtma #{res.id}</Text>
          <Badge text={res.holat} tone={res.holat === "topshirildi" ? "ok" : "info"} />
          <Field label="Mijoz" value={res.mijoz_ism || "—"} />
          <Field label="Jami" value={`${money(res.jami_narx)} so'm`} />
          <Field label="Qo'liga borganda to'lanadi" value={`${money(res.qoldiq_summa)} so'm`} />
          {(res.mahsulotlar || []).map((m: any, i: number) => (
            <Text key={i} style={s.item}>• {m.nomi} × {m.soni}</Text>
          ))}
          {!!res.mijoz_tel && <Btn label="📞 Mijozga qo'ng'iroq" tone="ghost" onPress={() => callPhone(res.mijoz_tel)} style={{ marginTop: 10 }} />}
          {topshirsaBoladi
            ? <Btn label="✅ Tovarni topshirdim" tone="store" onPress={topshir} disabled={busy} style={{ marginTop: 10 }} />
            : <Text style={s.hint}>Bu buyurtmani hozir topshirib bo'lmaydi (holat: {res.holat}).</Text>}
        </Card>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  h: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginBottom: 10 },
  item: { color: colors.text, marginTop: 4 },
  hint: { color: colors.textMuted, fontSize: font.small, marginTop: 10, textAlign: "center" },
});
