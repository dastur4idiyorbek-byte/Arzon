/** Do'kon admini ekranlari uchun: `/api/admin/stores` dan tanlangan do'konni yuklaydi. */
import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../../api";

export type AdminStore = {
  id: number; nomi: string; turi: string; tarif_turi: string; holat: string; ochiq: boolean;
  yetkazish_rejimi: string; mahsulot_limiti: number | null; tolov_usullari: any[]; obuna_tugashi: string | null;
  logo?: string | null; logotip?: string | null; manzil?: string | null; ish_vaqti?: string | null;
  mahsulot_soni?: number; yangi_buyurtmalar?: number; chek_kutmoqda?: number; punktlar_soni?: number;
};

export function obunaTugagan(s?: AdminStore | null): boolean {
  if (!s) return false;
  if (s.holat !== "faol") return true;
  return !!s.obuna_tugashi && new Date(s.obuna_tugashi).getTime() < Date.now();
}

export function useAdminStore(storeId: number) {
  const [store, setStore] = useState<AdminStore | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    const r = await api<AdminStore[]>("/api/admin/stores");
    setStore((r.ok && Array.isArray(r.data) ? r.data : []).find((x) => x.id === storeId) || null);
    setLoading(false);
  }, [storeId]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  return { store, loading, reload };
}
