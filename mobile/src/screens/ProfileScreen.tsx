import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Share, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api, xatoMatni } from "../api";
import { colors, radius, spacing, font, border } from "../theme";
import { useAuth } from "../auth/AuthContext";
import { Screen, Card } from "./panels/PanelUI";
import { Input, PrimaryButton } from "../ui/Form";

function Row({ icon, label, onPress, tone }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; tone?: string }) {
  return (
    <TouchableOpacity onPress={onPress} style={s.row} activeOpacity={0.7}>
      <Ionicons name={icon} size={22} color={tone || colors.brand} />
      <Text style={s.rowText}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </TouchableOpacity>
  );
}

export default function ProfileScreen({ navigation }: any) {
  const { user, roles, signOut, refresh } = useAuth();
  const [ism, setIsm] = useState("");
  const [tel, setTel] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setIsm(user?.ism || "");
    setTel(user?.tel || "");
  }, [user?.ism, user?.tel]);

  if (!user) {
    return (
      <Screen style={{ backgroundColor: colors.bgSoft }}>
        <Card style={{ alignItems: "center", paddingVertical: 32 }}>
          <Ionicons name="person-circle-outline" size={72} color={colors.textFaint} />
          <Text style={s.h2}>Profilga kiring</Text>
          <Text style={s.muted}>Buyurtma berish, sotuvchi bo'lish va profilni boshqarish uchun hisobingizga kiring.</Text>
          <View style={{ height: 16 }} />
          <PrimaryButton label="Kirish / Ro'yxatdan o'tish" onPress={() => navigation.navigate("Login")} />
        </Card>
        <Row icon="document-text-outline" label="📜 Foydalanish qoidalari" onPress={() => navigation.navigate("Rules")} tone={colors.textMuted} />
      </Screen>
    );
  }

  async function saqla() {
    setBusy(true);
    const { ok, status, data } = await api("/api/auth/me", { method: "PATCH", body: { ism: ism.trim(), tel: tel.trim() } });
    setBusy(false);
    if (ok) { await refresh(); Alert.alert("✅ Saqlandi", "Profil yangilandi."); }
    else Alert.alert("Saqlanmadi", xatoMatni(status, data));
  }

  const arzonId = `#${user.id}`;
  const o = (n: string) => () => navigation.navigate(n);

  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <Card>
        <Text style={s.h2}>{user.ism || user.email || "Foydalanuvchi"}</Text>
        {user.email ? <Text style={s.muted}>{user.email}</Text> : null}
        <TouchableOpacity style={s.idBox} onPress={() => Share.share({ message: `Mening ARZON ID raqamim: ${arzonId}` })}>
          <Text style={s.idLabel}>ARZON ID</Text>
          <Text style={s.idValue}>{arzonId}</Text>
          <Ionicons name="share-social-outline" size={20} color={colors.brand} />
        </TouchableOpacity>
      </Card>

      <Card>
        <Input label="Ism" value={ism} onChangeText={setIsm} placeholder="Ismingiz" />
        <Input label="Telefon" value={tel} onChangeText={setTel} placeholder="+996 ..." keyboardType="phone-pad" />
        <PrimaryButton label="Saqlash" onPress={saqla} busy={busy} />
      </Card>

      <Row icon="cube-outline" label="Buyurtmalarim" onPress={() => navigation.navigate("Buyurtmalar")} />
      <Row icon="storefront-outline" label="🏪 Sotuvchi bo'lish" onPress={o("BecomeSeller")} />
      <Row icon="document-text-outline" label="📜 Foydalanish qoidalari" onPress={o("Rules")} />

      {roles.includes("admin") && <Row icon="construct-outline" label="🛠 Do'kon paneli" onPress={o("AdminHome")} tone={colors.store} />}
      {roles.includes("super_admin") && <Row icon="shield-checkmark-outline" label="👑 Super-admin paneli" onPress={o("SuperAdminHome")} tone={colors.sale} />}
      {roles.includes("kuryer") && <Row icon="bicycle-outline" label="🚚 Kuryer paneli" onPress={o("KuryerHome")} tone={colors.info} />}

      <TouchableOpacity onPress={signOut} style={s.out}><Text style={s.outText}>Chiqish</Text></TouchableOpacity>
    </Screen>
  );
}

const s = StyleSheet.create({
  h2: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginTop: 6 },
  muted: { color: colors.textMuted, fontSize: font.small, textAlign: "center", marginTop: 4 },
  idBox: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12, backgroundColor: colors.brandSoft, borderRadius: radius.md, padding: 12 },
  idLabel: { color: colors.textMuted, fontWeight: "700", fontSize: font.small },
  idValue: { flex: 1, color: colors.brandDark, fontWeight: "900", fontSize: font.h2 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.bg, borderRadius: radius.lg, padding: 16, marginBottom: 10, ...border.hair },
  rowText: { flex: 1, color: colors.text, fontWeight: "700", fontSize: font.body },
  out: { alignItems: "center", padding: 16, marginTop: 8 },
  outText: { color: colors.sale, fontWeight: "800" },
});
