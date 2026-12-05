/**
 * Server uyg'onishi. Render bepul tarifida server 15 daqiqa so'rovsiz qolsa «uxlaydi»;
 * birinchi so'rov uni 30–60 soniyada uyg'otadi. Ilova ochilishi bilan /health ni chaqirib,
 * javob kelguncha brend animatsiyasini ko'rsatamiz (UygonishEkrani).
 * `serverTayyor` — bitta umumiy va'da: App ham, AuthContext ham shuni kutadi.
 */
import { API_URL } from "./api";

const MAKS_KUTISH_MS = 90_000;   // shundan keyin baribir ochamiz (internet yo'q bo'lishi mumkin)
const BIR_URINISH_MS = 15_000;

async function ping(): Promise<boolean> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), BIR_URINISH_MS);
  try {
    const r = await fetch(`${API_URL}/health`, { signal: ctrl.signal });
    return r.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

const kut = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function uygot(): Promise<boolean> {
  const boshi = Date.now();
  while (Date.now() - boshi < MAKS_KUTISH_MS) {
    if (await ping()) return true;
    await kut(1500);
  }
  return false;
}

export const serverTayyor: Promise<boolean> = uygot();
