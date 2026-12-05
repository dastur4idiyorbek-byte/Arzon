/**
 * Telegram orqali kirish / hisobga Telegramni ulash.
 *
 * Oqim: backend havola beradi -> Telegram'da ARZON boti ochiladi -> foydalanuvchi
 * «📱 Raqamni ulashish» tugmasini bosadi -> ilova /poll orqali natijani oladi.
 * Ilova fonga o'tganda taymerlar to'xtashi mumkin, shuning uchun ilovaga qaytilganda
 * (AppState "active") darhol yana tekshiramiz.
 *
 * rejim "kirish" — yangi sessiya (mehmon uchun); "ulash" — kirgan hisobga Telegram ulash.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Linking } from "react-native";
import { api, xatoMatni } from "../api";
import { useAuth, AuthUser } from "./AuthContext";

type Start = { token: string; bot_url: string; muddat_soniya: number };
type Poll = { holat: "kutilmoqda" }
  | { holat: "tasdiqlandi" | "boshqa_hisob"; token: string; user: AuthUser; roles: string[] };

const ORALIQ_MS = 2000;

export function useTelegramAuth(rejim: "kirish" | "ulash", onDone?: () => void) {
  const { signInWithToken } = useAuth();
  const [kutilmoqda, setKutilmoqda] = useState(false);
  const [boshlanmoqda, setBoshlanmoqda] = useState(false);
  const sessiya = useRef<{ token: string; tugash: number; botUrl: string } | null>(null);
  const taymer = useRef<ReturnType<typeof setInterval> | null>(null);
  const band = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const toxta = useCallback(() => {
    if (taymer.current) clearInterval(taymer.current);
    taymer.current = null;
    sessiya.current = null;
    setKutilmoqda(false);
  }, []);

  const tekshir = useCallback(async () => {
    const s = sessiya.current;
    if (!s || band.current) return;
    if (Date.now() > s.tugash) {
      toxta();
      Alert.alert("Vaqt tugadi", "Telegram'da tasdiqlanmadi. Qaytadan urinib ko'ring.");
      return;
    }
    band.current = true;
    const r = await api<Poll>("/api/auth/telegram/poll", { method: "POST", body: { token: s.token } });
    band.current = false;
    if (sessiya.current?.token !== s.token) return; // bu orada bekor qilingan
    if (r.ok && r.data?.holat === "tasdiqlandi") {
      toxta();
      await signInWithToken(r.data.token, r.data.user, r.data.roles);
      doneRef.current?.();
    } else if (r.ok && r.data?.holat === "boshqa_hisob") {
      // Bu Telegram boshqa (masalan, boshqa telefonda ochilgan) ARZON hisobiga ulangan — o'sha hisobga o'tish taklifi.
      toxta();
      const d = r.data;
      Alert.alert("Bu Telegram boshqa hisobga ulangan",
        `Bu Telegram ARZON ID #${d.user.id}${d.user.ism ? ` (${d.user.ism})` : ""} hisobiga ulangan. ` +
        "Bitta Telegram bilan bir nechta qurilmada kirish mumkin — shu qurilmada ham o'sha hisobga o'tasizmi?", [
          { text: "Yo'q", style: "cancel" },
          { text: "Ha, o'tish", onPress: async () => { await signInWithToken(d.token, d.user, d.roles); doneRef.current?.(); } },
        ]);
    } else if (!r.ok && r.status !== 0) {
      toxta();
      Alert.alert(rejim === "ulash" ? "Ulanmadi" : "Kirib bo'lmadi", xatoMatni(r.status, r.data));
    }
  }, [rejim, signInWithToken, toxta]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (h) => { if (h === "active") tekshir(); });
    return () => { sub.remove(); if (taymer.current) clearInterval(taymer.current); };
  }, [tekshir]);

  const botniOch = useCallback(async () => {
    const url = sessiya.current?.botUrl;
    if (!url) return;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Telegram ochilmadi", "Telegram ilovasi o'rnatilganini tekshiring.");
    }
  }, []);

  const boshla = useCallback(async () => {
    if (boshlanmoqda) return;
    setBoshlanmoqda(true);
    const yol = rejim === "ulash" ? "/api/auth/telegram/link/start" : "/api/auth/telegram/start";
    const r = await api<Start>(yol, { method: "POST" });
    setBoshlanmoqda(false);
    if (!r.ok || !r.data) {
      Alert.alert("Telegram", xatoMatni(r.status, r.data));
      return;
    }
    if (taymer.current) clearInterval(taymer.current);
    sessiya.current = { token: r.data.token, botUrl: r.data.bot_url, tugash: Date.now() + r.data.muddat_soniya * 1000 };
    setKutilmoqda(true);
    taymer.current = setInterval(tekshir, ORALIQ_MS);
    await botniOch();
  }, [boshlanmoqda, rejim, tekshir, botniOch]);

  return { boshla, bekor: toxta, botniOch, kutilmoqda, boshlanmoqda };
}
