/** Profilni tahrirlash (Sozlamalar ichidan): ism va telefon. Backend: PATCH /api/auth/me. */
import React, { useState } from "react";
import { View, StyleSheet, Alert, ScrollView } from "react-native";
import { Text } from "../ui/Matn";
import { Ionicons } from "../ui/Ikonka";
import { api, xatoMatni } from "../api";
import { colors, spacing, font, border } from "../theme";
import { useAuth } from "../auth/AuthContext";
import { Input, PrimaryButton } from "../ui/Form";

export default function EditProfileScreen({ navigation }: any) {
  const { user, refresh } = useAuth();
  const [ism, setIsm] = useState(user?.ism || "");
  const [tel, setTel] = useState(user?.tel || "");
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const telOzgardi = tel.trim() !== (user.tel || "");

  async function saqla() {
    setBusy(true);
    const { ok, status, data } = await api("/api/auth/me", { method: "PATCH", body: { ism: ism.trim(), tel: tel.trim() } });
    setBusy(false);
    if (ok) { await refresh(); navigation.goBack(); }
    else Alert.alert("Saqlanmadi", xatoMatni(status, data));
  }

  return (
    <ScrollView style={s.container} contentContainerStyle={s.ichi} keyboardShouldPersistTaps="handled">
      <View style={s.karta}>
        <Input label="Ism va familiya" value={ism} onChangeText={setIsm} placeholder="Ismingiz" />
        <Input label="Telefon" value={tel} onChangeText={setTel} placeholder="+998 90 123 45 67" keyboardType="phone-pad" />
        {user.tel_tasdiqlangan && !telOzgardi && (
          <View style={s.holat}>
            <Ionicons name="checkmark-circle" size={14} color={colors.store} />
            <Text style={s.holatText}>Raqam Telegram orqali tasdiqlangan</Text>
          </View>
        )}
        {user.tel_tasdiqlangan && telOzgardi && (
          <Text style={s.ogoh}>Raqamni qo'lda o'zgartirsangiz, u tasdiqlanmagan bo'lib qoladi.</Text>
        )}
        <PrimaryButton label="Saqlash" onPress={saqla} busy={busy} />
      </View>
      <Text style={s.izoh}>Profil rasmini almashtirish uchun profil sahifasidagi rasmga bosing.</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  ichi: { padding: spacing.lg },
  karta: { backgroundColor: colors.bg, borderRadius: 22, padding: spacing.lg, ...border.hair },
  holat: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: -4, marginBottom: spacing.md },
  holatText: { color: colors.store, fontWeight: "700", fontSize: font.small },
  ogoh: { color: colors.warn, fontSize: font.small, fontWeight: "600", marginTop: -4, marginBottom: spacing.md },
  izoh: { color: colors.textMuted, fontSize: font.small, textAlign: "center", marginTop: spacing.md },
});
