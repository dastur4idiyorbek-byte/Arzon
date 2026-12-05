/**
 * Sozlamalar (profildagi ☰ tugmasidan ochiladi) — profil sahifasi uzun bo'lib ketmasligi uchun
 * kam ishlatiladigan narsalar shu yerda: profilni tahrirlash, ulangan hisoblar (Telegram ulash),
 * til, tungi rejim, foydalanish shartlari, ilova haqida, chiqish.
 * Til va tungi rejim hozircha «tez orada»: ilova matnlari va ranglari hali bitta (o'zbekcha, yorug').
 */
import React from "react";
import { View, StyleSheet, TouchableOpacity, Alert, ScrollView, ActivityIndicator } from "react-native";
import { Text } from "../ui/Matn";
import { Ionicons } from "../ui/Ikonka";
import { colors, radius, spacing, font, border } from "../theme";
import { useAuth } from "../auth/AuthContext";
import { useTelegramAuth } from "../auth/useTelegramAuth";

const TG = "#229ED9";
type Ikon = keyof typeof Ionicons.glyphMap;

function Qator({ icon, rang, label, izoh, onPress, oxiri }: {
  icon: Ikon; rang?: string; label: string; izoh?: string; onPress?: () => void; oxiri?: React.ReactNode;
}) {
  const r = rang || colors.text;
  const ichi = (
    <View style={s.qator}>
      <View style={[s.ikon, { backgroundColor: r + "14" }]}><Ionicons name={icon} size={18} color={r} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.label}>{label}</Text>
        {!!izoh && <Text style={s.izoh} numberOfLines={2}>{izoh}</Text>}
      </View>
      {oxiri ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textFaint} /> : null)}
    </View>
  );
  return onPress ? <TouchableOpacity onPress={onPress} activeOpacity={0.6}>{ichi}</TouchableOpacity> : ichi;
}

const Chiziq = () => <View style={s.chiziq} />;

function Yorliq({ text, ok }: { text: string; ok?: boolean }) {
  return (
    <View style={[s.yorliq, { backgroundColor: ok ? colors.storeSoft : colors.secondaryBg }]}>
      {ok && <Ionicons name="checkmark-circle" size={12} color={colors.store} />}
      <Text style={[s.yorliqText, { color: ok ? colors.store : colors.textMuted }]}>{text}</Text>
    </View>
  );
}

function Bolim({ nom, children }: { nom: string; children: React.ReactNode }) {
  return (
    <View>
      <Text style={s.bolim}>{nom}</Text>
      <View style={s.karta}>{children}</View>
    </View>
  );
}

export default function SettingsScreen({ navigation }: any) {
  const { user, signOut } = useAuth();
  const tg = useTelegramAuth("ulash", () => Alert.alert("✅ Telegram ulandi", "Raqamingiz tasdiqlandi. Endi sotuvchi bo'lishingiz mumkin."));
  const tezOrada = (nima: string) => () => Alert.alert(nima, "Bu sozlama tez orada qo'shiladi.");

  function chiqish() {
    Alert.alert("Chiqish", "Hisobingizdan chiqmoqchimisiz?", [
      { text: "Yo'q", style: "cancel" },
      { text: "Chiqish", style: "destructive", onPress: async () => { await signOut(); navigation.goBack(); } },
    ]);
  }

  return (
    <ScrollView style={s.container} contentContainerStyle={s.ichi}>
      {!!user && (
        <Bolim nom="Profil">
          <Qator icon="person-outline" rang={colors.brand} label="Profilni tahrirlash" izoh="Ism, telefon raqami"
            onPress={() => navigation.navigate("EditProfile")} />
        </Bolim>
      )}

      {!!user && (
        <Bolim nom="Ulangan hisoblar">
          <Qator icon="paper-plane" rang={TG} label="Telegram"
            izoh={user.telegram_id
              ? (user.telegram_username ? `@${user.telegram_username}` : "Ulangan")
              : tg.kutilmoqda ? "Telegram'da «📱 Raqamni ulashish» tugmasini bosing" : "Sotuvchi bo'lish uchun shart"}
            oxiri={user.telegram_id ? <Yorliq ok text="Ulangan" />
              : tg.kutilmoqda
                ? <View style={s.kutish}>
                    <ActivityIndicator size="small" color={TG} />
                    <TouchableOpacity onPress={tg.bekor} hitSlop={8}><Text style={s.bekor}>Bekor</Text></TouchableOpacity>
                  </View>
                : <TouchableOpacity style={s.ulash} onPress={tg.boshla} disabled={tg.boshlanmoqda}>
                    {tg.boshlanmoqda ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.ulashText}>Ulash</Text>}
                  </TouchableOpacity>} />
          <Chiziq />
          <Qator icon="mail-outline" rang={colors.info} label="Email" izoh={user.email || "Ulanmagan"}
            oxiri={user.email ? <Yorliq ok text="Ulangan" /> : null} />
          <Chiziq />
          <Qator icon="logo-google" rang={colors.sale} label="Google" izoh={user.google_ulangan ? "Ulangan" : "Ulanmagan"}
            oxiri={user.google_ulangan ? <Yorliq ok text="Ulangan" /> : null} />
        </Bolim>
      )}

      <Bolim nom="Ilova">
        <Qator icon="language-outline" rang={colors.store} label="Til" izoh="O'zbekcha" onPress={tezOrada("Til")}
          oxiri={<Yorliq text="Tez orada" />} />
        <Chiziq />
        <Qator icon="moon-outline" rang={colors.text} label="Tungi rejim" izoh="Yorug' rejim" onPress={tezOrada("Tungi rejim")}
          oxiri={<Yorliq text="Tez orada" />} />
      </Bolim>

      <Bolim nom="Ma'lumot">
        <Qator icon="document-text-outline" rang={colors.textMuted} label="Foydalanish shartlari" onPress={() => navigation.navigate("Rules")} />
        <Chiziq />
        <Qator icon="information-circle-outline" rang={colors.textMuted} label="Ilova haqida" onPress={() => navigation.navigate("About")} />
      </Bolim>

      {!!user && (
        <TouchableOpacity onPress={chiqish} style={s.chiqish} activeOpacity={0.7}>
          <Ionicons name="log-out-outline" size={18} color={colors.sale} />
          <Text style={s.chiqishText}>Chiqish</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgSoft },
  ichi: { padding: spacing.lg, paddingBottom: 48 },
  bolim: { fontSize: font.small, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.6, textTransform: "uppercase", marginTop: spacing.sm, marginBottom: spacing.sm, marginLeft: 4 },
  karta: { backgroundColor: colors.bg, borderRadius: 22, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, marginBottom: spacing.md, ...border.hair },
  qator: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
  ikon: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  label: { color: colors.text, fontWeight: "800", fontSize: font.body },
  izoh: { color: colors.textMuted, fontSize: font.small, marginTop: 1 },
  chiziq: { height: 1, backgroundColor: colors.lineSoft, marginVertical: 6, marginLeft: 48 },
  yorliq: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, height: 22, borderRadius: radius.pill },
  yorliqText: { fontSize: 10.5, fontWeight: "800" },
  ulash: { backgroundColor: TG, borderRadius: radius.pill, paddingHorizontal: 16, height: 32, minWidth: 70, alignItems: "center", justifyContent: "center" },
  ulashText: { color: "#fff", fontWeight: "900", fontSize: font.small },
  kutish: { flexDirection: "row", alignItems: "center", gap: 10 },
  bekor: { color: colors.textMuted, fontWeight: "800", fontSize: font.small },
  chiqish: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, padding: 16, marginTop: spacing.sm, backgroundColor: colors.bg, borderRadius: 22, ...border.hair },
  chiqishText: { color: colors.sale, fontWeight: "900" },
});
