/**
 * Yetkazish sozlamasi: «O'zim yetkazaman» (shaxsiy hudud/soat jadvali) yoki «ARZON kuryeri».
 * Backend: PATCH /api/admin/stores/{id} {yetkazish_rejimi, kuryer_narxi}, GET/POST /api/admin/stores/{id}/zones,
 *          PATCH/DELETE /api/admin/zones/{id}.
 */
import React, { useCallback, useEffect, useState } from "react";
import { Alert, Switch, View, StyleSheet, TouchableOpacity } from "react-native";
import { Text } from "../../ui/Matn";
import { useFocusEffect } from "@react-navigation/native";
import { api, money, xatoMatni } from "../../api";
import { colors, font } from "../../theme";
import { Hudud } from "../../types";
import { Screen, Card, Loader, Btn, Empty } from "./PanelUI";
import { Chips, Input, PrimaryButton } from "../../ui/Form";
import { useAdminStore } from "./useStore";

type Forma = { id?: number; hudud_nomi: string; vaqt_oraligi: string; boshlanish_soati: string; narx: string; faol: boolean };
const BOSH: Forma = { hudud_nomi: "", vaqt_oraligi: "", boshlanish_soati: "", narx: "0", faol: true };

export default function AdminDeliveryScreen({ route }: any) {
  const storeId: number = route.params.storeId;
  const { store, loading, reload } = useAdminStore(storeId);
  const [rejim, setRejim] = useState("ozi");
  const [narx, setNarx] = useState("0");
  const [zones, setZones] = useState<Hudud[]>([]);
  const [forma, setForma] = useState<Forma | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (store) setRejim(store.yetkazish_rejimi || "ozi"); }, [store]);
  const loadZones = useCallback(async () => {
    const r = await api<Hudud[]>(`/api/admin/stores/${storeId}/zones`);
    setZones(r.ok && Array.isArray(r.data) ? r.data : []);
  }, [storeId]);
  useFocusEffect(useCallback(() => { loadZones(); }, [loadZones]));

  async function rejimSaqla() {
    setBusy(true);
    const body: any = { yetkazish_rejimi: rejim };
    if (rejim === "ozi") body.kuryer_narxi = Number(narx.replace(/\D/g, "")) || 0;
    const r = await api(`/api/admin/stores/${storeId}`, { method: "PATCH", body });
    setBusy(false);
    if (r.ok) { Alert.alert("✅ Saqlandi", rejim === "ozi" ? "Siz o'zingiz yetkazasiz." : "Buyurtmalarni ARZON kuryeri yetkazadi."); reload(); }
    else Alert.alert("Saqlanmadi", xatoMatni(r.status, r.data));
  }

  async function zonaSaqla() {
    if (!forma) return;
    if (!forma.hudud_nomi.trim()) return Alert.alert("Diqqat", "Hudud nomini kiriting.");
    const body = {
      hudud_nomi: forma.hudud_nomi.trim(), vaqt_oraligi: forma.vaqt_oraligi.trim() || null,
      boshlanish_soati: forma.boshlanish_soati.trim() || null, narx: Number(forma.narx.replace(/\D/g, "")) || 0, faol: forma.faol,
    };
    const r = forma.id
      ? await api(`/api/admin/zones/${forma.id}`, { method: "PATCH", body })
      : await api(`/api/admin/stores/${storeId}/zones`, { method: "POST", body });
    if (r.ok) { setForma(null); loadZones(); } else Alert.alert("Saqlanmadi", xatoMatni(r.status, r.data));
  }

  function zonaOchir(z: Hudud) {
    Alert.alert("O'chirish", `«${z.hudud_nomi}» o'chirilsinmi?`, [
      { text: "Yo'q", style: "cancel" },
      { text: "O'chirish", style: "destructive", onPress: async () => { await api(`/api/admin/zones/${z.id}`, { method: "DELETE" }); loadZones(); } },
    ]);
  }

  if (loading) return <Loader />;
  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <Card>
        <Text style={s.h}>Kim yetkazadi?</Text>
        <Chips value={rejim} onChange={setRejim} items={[{ key: "ozi", label: "🛵 O'zim yetkazaman" }, { key: "platforma", label: "🚚 ARZON kuryeri" }]} />
        {rejim === "ozi" ? (
          <Input label="Standart kuryer narxi (som) — jadval bo'lmasa" value={narx} onChangeText={setNarx} keyboardType="numeric" />
        ) : (
          <Text style={s.muted}>Buyurtmalarni platforma kuryerlari yetkazadi. Hudud va narxlar super-admin jadvalidan olinadi.</Text>
        )}
        <PrimaryButton label="Saqlash" onPress={rejimSaqla} busy={busy} tone="store" />
      </Card>

      {rejim === "ozi" && (
        <>
          <Text style={s.h}>Shaxsiy yetkazish jadvali</Text>
          {zones.length === 0 && !forma && <Empty text="Jadval yo'q — mijoz faqat manzil kiritadi." />}
          {zones.map((z) => (
            <Card key={z.id}>
              <Text style={s.nomi}>{z.hudud_nomi}  {z.faol === false ? "(o'chiq)" : ""}</Text>
              <Text style={s.muted}>{z.vaqt_oraligi || "—"} · boshlanish: {z.boshlanish_soati || "—"} · {money(z.narx)} som</Text>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                <Btn label="Tahrirlash" tone="ghost" style={{ flex: 1 }}
                  onPress={() => setForma({ id: z.id, hudud_nomi: z.hudud_nomi, vaqt_oraligi: z.vaqt_oraligi || "", boshlanish_soati: z.boshlanish_soati || "", narx: String(z.narx), faol: z.faol !== false })} />
                <Btn label="O'chirish" tone="sale" style={{ flex: 1 }} onPress={() => zonaOchir(z)} />
              </View>
            </Card>
          ))}
          {forma ? (
            <Card>
              <Input label="Hudud nomi" value={forma.hudud_nomi} onChangeText={(t) => setForma({ ...forma, hudud_nomi: t })} />
              <Input label="Soat oralig'i" value={forma.vaqt_oraligi} onChangeText={(t) => setForma({ ...forma, vaqt_oraligi: t })} placeholder="14:00–16:00" />
              <Input label="Boshlanish soati" value={forma.boshlanish_soati} onChangeText={(t) => setForma({ ...forma, boshlanish_soati: t })} placeholder="14" keyboardType="numeric" />
              <Input label="Kuryer narxi (som)" value={forma.narx} onChangeText={(t) => setForma({ ...forma, narx: t })} keyboardType="numeric" />
              <View style={s.sw}><Text style={s.muted}>Faol</Text><Switch value={forma.faol} onValueChange={(v) => setForma({ ...forma, faol: v })} trackColor={{ true: colors.store }} /></View>
              <PrimaryButton label="Saqlash" onPress={zonaSaqla} tone="store" />
              <TouchableOpacity onPress={() => setForma(null)} style={{ padding: 12, alignItems: "center" }}><Text style={{ color: colors.textMuted, fontWeight: "700" }}>Bekor qilish</Text></TouchableOpacity>
            </Card>
          ) : <Btn label="＋ Hudud qo'shish" onPress={() => setForma({ ...BOSH })} />}
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  h: { fontSize: font.h3, fontWeight: "800", color: colors.text, marginBottom: 8, marginTop: 4 },
  nomi: { fontWeight: "800", color: colors.text, fontSize: font.body },
  muted: { color: colors.textMuted, fontSize: font.small, marginBottom: 8 },
  sw: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
});
