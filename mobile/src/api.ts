/**
 * ARZON backend (FastAPI + Neon) bilan REST orqali ishlash.
 *
 * Backend O'ZGARMAYDI — bu native ilova undan API orqali foydalanadi.
 * Autentifikatsiya (JWT) 2-bosqichда qo'shiladi: token shu yerда saqlanadi
 * va har so'rovга `Authorization: Bearer <token>` qo'shiladi.
 */
import Constants from "expo-constants";

export const API_URL: string =
  (Constants.expoConfig?.extra?.apiUrl as string) ||
  "https://arzon-backend.onrender.com";

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

/** Fayl yuklash (multipart) uchun — Content-Type'ni fetch o'zi qo'yishi kerak. */
export function authHeader(): Record<string, string> {
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

export type ApiResult<T> = { ok: boolean; status: number; data: T | null };

/** Server "uyquda" bo'lsa birinchi so'rov sekin uyg'otadi — shuncha kutamiz. */
const TIMEOUT_MS = 45000;

/** Render server yangilanayotganda / uyg'onayotganda 502-504 qaytaradi — so'rov ilovaga yetmagan, qayta yuborish xavfsiz. */
const QAYTA_KODLAR = [502, 503, 504];

export async function api<T = any>(
  path: string,
  opts: { method?: string; body?: unknown } = {}
): Promise<ApiResult<T>> {
  let r = await bitta<T>(path, opts);
  for (let urinish = 1; urinish <= 3 && QAYTA_KODLAR.includes(r.status); urinish++) {
    await new Promise((ok) => setTimeout(ok, 2500 * urinish));
    r = await bitta<T>(path, opts);
  }
  return r;
}

async function bitta<T>(path: string, opts: { method?: string; body?: unknown }): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(API_URL + path, {
      method: opts.method || "GET",
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
    });
    let data: T | null = null;
    try {
      data = (await res.json()) as T;
    } catch {
      data = null;
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    // status 0 = internetga/serverga umuman ulanib bo'lmadi.
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

const MAYDONLAR: Record<string, string> = {
  nomi: "Nomi", narxi: "Narxi", olcham: "O'lchamlar", rang: "Ranglar", tavsif: "Tavsif", kategoriya: "Kategoriya",
  miqdor: "Miqdor", skidka_foizi: "Chegirma", variantlar: "Variantlar", narx: "Variant narxi", birlik: "Birlik",
  qadam: "Qadam", variant_turi: "Variant turi",
};

/** Xatolikni foydalanuvchi tushunadigan matnga aylantiradi. */
export function xatoMatni(status: number, data: any): string {
  if (status === 0) {
    return (
      "Serverga ulanib bo'lmadi.\n\n" +
      "• Internetingizni tekshiring\n" +
      "• Server uyquda bo'lishi mumkin — 30 soniyadan keyin qayta urinib ko'ring"
    );
  }
  const d = data?.detail;
  if (Array.isArray(d)) {
    // FastAPI tekshiruv xatolari: [{loc: [..., "olcham"], msg: "..."}] — qaysi maydon ekanini aytamiz.
    return d.map((e: any) => {
      const maydon = Array.isArray(e?.loc) ? e.loc[e.loc.length - 1] : "";
      const nom = MAYDONLAR[String(maydon)] || String(maydon || "");
      const max = e?.ctx?.max_length;
      return `${nom ? nom + ": " : ""}${max ? `${max} belgidan oshmasin` : e?.msg || "noto'g'ri qiymat"}`;
    }).join("\n");
  }
  if (typeof d === "string" && d) return d;
  if (status >= 500) {
    return "Server vaqtincha javob bermadi (yangilanayotgan bo'lishi mumkin).\nBir daqiqadan keyin qayta urinib ko'ring.";
  }
  return `Xatolik yuz berdi (kod: ${status}).`;
}

export function money(n: number | string): string {
  return Number(n).toLocaleString("en-US");
}
