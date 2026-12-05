import React from "react";
import { StyleSheet } from "react-native";
import { Text } from "../ui/Matn";
import { colors, font, spacing } from "../theme";
import { Screen } from "./panels/PanelUI";

const QOIDALAR: [string, string][] = [
  ["1. To'lov tartibi", "Magazin tovarlarini kuryer orqali olishda oldindan 50% tovar narxi + 100% yetkazish haqi to'lanadi, qolgan 50% tovar qo'lingizga kelganda to'lanadi. Punktdan olish va kafe/oshxona buyurtmalarida 100% oldindan to'lov."],
  ["2. Chek", "To'lovdan keyin chek rasmini buyurtmaga yuklang. Chek sotuvchi tomonidan tekshiriladi; tasdiqlangach buyurtma kodi beriladi."],
  ["3. Yetkazish jadvali", "Yetkazish hudud va soat oralig'i bo'yicha amalga oshiriladi. Tanlangan soat o'tib ketgan bo'lsa, buyurtma ertasiga yetkaziladi."],
  ["4. Mijoz rad etsa", "Kuryer tovarni olib kelganda mijoz rad etsa, oldindan to'langan summadan yetkazish haqi ushlab qolinadi, qolgan 50% qaytariladi."],
  ["5. Tovar holati", "Tovar holati (Yangi, B/U, Kamchiligi bor) sotuvchi tomonidan to'g'ri ko'rsatilishi shart. Kamchilik haqidagi izohni sotib olishdan oldin o'qing."],
  ["6. Shikoyat", "Muammo bo'lsa, buyurtmalar bo'limidan «Shikoyat yuborish» orqali murojaat qiling. Shikoyat ko'rib chiqilib, javob beriladi."],
  ["7. Sotuvchilar", "Sotuvchi bo'lish uchun pasport (old, orqa) va selfi tasdiqlanadi. Obuna muddati tugasa, do'kon tovarlari sotuvdan vaqtincha to'xtatiladi."],
  ["8. Taqiqlangan holatlar", "Soxta chek yuklash, yolg'on ma'lumot berish va boshqa foydalanuvchilarni aldash hisobni bloklashga olib keladi."],
];

export default function RulesScreen() {
  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <Text style={s.h1}>📜 Foydalanish qoidalari</Text>
      {QOIDALAR.map(([t, m]) => (
        <React.Fragment key={t}>
          <Text style={s.h2}>{t}</Text>
          <Text style={s.p}>{m}</Text>
        </React.Fragment>
      ))}
    </Screen>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: font.h1, fontWeight: "900", color: colors.text, marginBottom: spacing.md },
  h2: { fontSize: font.h3, fontWeight: "800", color: colors.text, marginTop: spacing.md },
  p: { fontSize: font.body, color: colors.textMuted, lineHeight: 21, marginTop: 4 },
});
