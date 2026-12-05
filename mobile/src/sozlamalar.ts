/**
 * Platformaning ochiq sozlamalari (GET /api/sozlamalar). Hozircha bitta: yetkazib berish yoqilganmi.
 * O'chiq bo'lsa (boshlanishda shunday) — xaridor faqat punktdan olib ketadi, kuryer bo'limlari yashiriladi.
 * Super-admin yoqqanda ilova keyingi ochilishda (yoki ekranga qaytganda) buni ko'radi.
 */
import { useEffect, useState } from "react";
import { api } from "./api";

let kesh: boolean | null = null;
const tinglovchilar = new Set<(v: boolean) => void>();

export async function yetkazishniYangila(): Promise<boolean> {
  const r = await api<{ yetkazish_yoqilgan?: boolean }>("/api/sozlamalar");
  if (r.ok && r.data) {
    kesh = !!r.data.yetkazish_yoqilgan;
    tinglovchilar.forEach((f) => f(kesh!));
  }
  return !!kesh;
}

export function setYetkazishKesh(v: boolean) {
  kesh = v;
  tinglovchilar.forEach((f) => f(v));
}

/** true — yetkazib berish bor; false — faqat punktdan olib ketish. */
export function useYetkazish(): boolean {
  const [v, setV] = useState<boolean>(!!kesh);
  useEffect(() => {
    tinglovchilar.add(setV);
    yetkazishniYangila();
    return () => { tinglovchilar.delete(setV); };
  }, []);
  return v;
}
