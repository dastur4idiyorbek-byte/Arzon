/**
 * Autentifikatsiya konteksti — JWT tokenни xavfsiz saqlaydi (SecureStore),
 * har so'rovга qo'shadi va foydalanuvchi rolларини beradi.
 */
import React, { createContext, useContext, useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { api, setAuthToken } from "../api";
import { serverTayyor } from "../server";
import { registerPush, unregisterPush } from "../push";

const TOKEN_KEY = "arzon_token";

export type Obuna = {
  store_id: number;
  dokon_nomi: string;
  /** "magazin" yoki "kafe" — profilda «Magazin/Oshxona boshqaruvi» deb yozish uchun. */
  turi?: string;
  tarif_turi: "lite" | "pro" | "kafe" | string;
  holat: string;
  /** ISO sana; null — muddatsiz. */
  tugash: string | null;
};

export type AuthUser = {
  id: number;
  /** ARZON ID — foydalanuvchining yagona raqami (kirish usulidan qat'i nazar). */
  arzon_id: number;
  ism: string | null;
  email: string | null;
  tel: string | null;
  /** Raqam Telegram orqali tasdiqlangan. */
  tel_tasdiqlangan?: boolean;
  google_ulangan?: boolean;
  apple_ulangan?: boolean;
  /** Profil rasmi. */
  rasm_url?: string | null;
  /** Foydalanuvchi boshqaradigan do'konlar obunasi (sotuvchi bo'lsa). */
  obunalar?: Obuna[];
  telegram_id: number | null;
  telegram_username?: string | null;
  is_kuryer?: boolean;
};

type AuthState = {
  loading: boolean;
  user: AuthUser | null;
  roles: string[];
  signInWithToken: (token: string, user: AuthUser, roles: string[]) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthState>({} as AuthState);
export const useAuth = () => useContext(Ctx);

/**
 * Mehmon rejimi: ilova loginsiz ochiladi. Kirish talab qiladigan amal (buyurtma,
 * sotuvchi bo'lish, profil) oldidan `kirish(navigation)` chaqiriladi — mehmon bo'lsa
 * Login ekrani ochiladi va `false` qaytadi.
 */
export function useRequireAuth() {
  const { user } = useAuth();
  return (navigation: any): boolean => {
    if (user) return true;
    navigation.navigate("Login");
    return false;
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [roles, setRoles] = useState<string[]>([]);

  async function loadFromToken(token: string) {
    setAuthToken(token);
    await serverTayyor; // uxlagan server uyg'onguncha kutamiz
    let r = await api<{ user: AuthUser; roles: string[] }>("/api/auth/me");
    if (r.status === 0 || r.status >= 500) r = await api<{ user: AuthUser; roles: string[] }>("/api/auth/me");
    if (r.ok && r.data) {
      setUser(r.data.user);
      setRoles(r.data.roles);
      registerPush(); // push tokenини backendга yozamiz (Phase 5)
    } else if (r.status === 401 || r.status === 403 || r.status === 404) {
      await signOut(); // token haqiqatan yaroqsiz
    }
    // Aks holda (internet/server javob bermadi) tokenni o'chirmaymiz — keyingi safar o'zi kiradi.
  }

  useEffect(() => {
    (async () => {
      const token = await SecureStore.getItemAsync(TOKEN_KEY);
      if (token) await loadFromToken(token);
      setLoading(false);
    })();
  }, []);

  async function signInWithToken(token: string, u: AuthUser, r: string[]) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    setAuthToken(token);
    setUser(u);
    setRoles(r);
    registerPush(); // push tokenини backendга yozamiz (Phase 5)
  }

  async function signOut() {
    await unregisterPush(); // token hali borда o'chiramiz
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setAuthToken(null);
    setUser(null);
    setRoles([]);
  }

  async function refresh() {
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    if (token) await loadFromToken(token);
  }

  return (
    <Ctx.Provider value={{ loading, user, roles, signInWithToken, signOut, refresh }}>
      {children}
    </Ctx.Provider>
  );
}
