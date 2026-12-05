import { API_URL } from "./api";
export type Product = {
  id: number;
  nomi: string;
  tavsif?: string | null;
  narxi: number;
  sotuv_narxi?: number | null;
  skidka_foizi?: number;
  rasm_url?: string | null;
  rasm_urls?: string[];
  korinish?: string;
  tugadi?: boolean;
  store_nomi?: string | null;
  store_id: number;
  olcham?: string | null;
  rang?: string | null;
  /** Chegirma qachon tugashi (ISO) — taymer shu bo'yicha ishlaydi. */
  skidka_muddati?: string | null;
  /** Rasm nisbati: '1:1' | '4:3' | '3:4' | '9:16' | '16:9'. */
  rasm_nisbati?: string | null;
  /** Omborda qolgan dona (null = cheksiz). */
  miqdor?: number | null;
  /** 🔥 Qaynoq chegirma (oddiy chegirmaga qo'shimcha), faqat amaldagisi; tugash vaqti ISO. */
  qaynoq_foizi?: number;
  qaynoq_tugash?: string | null;
  /** Asl narxdan jami necha foiz arzon (oddiy + qaynoq). */
  umumiy_foiz?: number;
  /** O'rtacha baho (1–5), fikr bo'lmasa null. */
  reyting?: number | null;
  sharhlar_soni?: number;
  /** Nechta dona sotilgan (bekor qilinganlarsiz). */
  sotilgan?: number;
  kategoriya?: string | null;
  /** "yangi" | "bu" | "kamchilik" */
  holat_turi?: string | null;
  holat_izohi?: string | null;
  /** Taom porsiyasi (faqat kafe). */
  porsiya?: string | null;
  tayyorlanish_daq?: number | null;
  /** true = taom tugadi (stop-list). */
  stop_list?: boolean;
  /** Do'kon obunasi tugagan: sotish to'xtatilgan. */
  sotish_toxtatilgan?: boolean;
  /** O'lchov birligi: narx va miqdor shu birlikda (dona, kg, g, l, ml, m, sm...). */
  birlik?: string | null;
  /** Kamida / qadami shuncha birlik (masalan 10 ml). */
  qadam?: number | null;
  /** Har xil narxli variantlar sarlavhasi (Hajmi, Og'irligi...) va ro'yxati. */
  variant_turi?: string | null;
  variantlar?: { nomi: string; narx: number; sotuv_narxi?: number | null }[];
};

export type CartLine = {
  product: Product;
  soni: number;
  olcham?: string | null;
  rang?: string | null;
  /** Tanlangan narxli variant nomi (masalan «50 ml»). */
  variant?: string | null;
  /** Chegirma qachon tugashi (ISO) — taymer shu bo'yicha ishlaydi. */
  skidka_muddati?: string | null;
  /** Rasm nisbati: '1:1' | '4:3' | '3:4' | '9:16' | '16:9'. */
  rasm_nisbati?: string | null;
  /** Omborda qolgan dona (null = cheksiz). */
  miqdor?: number | null;
};

export type Order = {
  id: number;
  kod: string;
  /** 🎁 Sovg'a aksiyasi kodi — bu xaridga sovg'a chiqqan bo'lsa (nimaligi aytilmaydi). */
  sovga_kodi?: string | null;
  sovga_berildi?: boolean;
  jami_narx: number;
  holat: string;
  mahsulotlar: any[];
  yetkazish_turi?: string;
  store_id?: number;
  oldindan_summa?: number;
  qoldiq_summa?: number;
  qaytarilgan_summa?: number;
  /** Quyidagilar backend `/api/orders` da hozircha yo'q bo'lishi mumkin — bo'lsa ko'rsatiladi. */
  tolov_turi?: string | null;
  tolov_holati?: string | null;
  hudud_nomi?: string | null;
  yetkazish_vaqti?: string | null;
  boshlanish_soati?: string | null;
  mijoz_rad_etdi?: boolean;
  chek_rasm_url?: string | null;
  store_nomi?: string | null;
  store_logotip?: string | null;
  manzil?: string | null;
  store_tel?: string | null;
  yaratilgan_vaqt?: string | null;
  yetkazish_narxi?: number;
  /** Narx tafsiloti: asl (chegirmasiz) → chegirma → promo → jami. */
  asl_summa?: number;
  tovar_summa?: number;
  chegirma_summa?: number;
  promo_summa?: number;
  promo_kod?: string | null;
  promo_foiz?: number | null;
  /** Holatlar tarixi {holat: ISO vaqt}. */
  tarix?: Record<string, string>;
  /** Punktdan olinadigan buyurtma: qayerdan olib ketiladi (punkt yoki do'kon manzili). */
  olish_joyi?: {
    nomi?: string | null; manzil?: string | null; ish_vaqti?: string | null;
    lat?: number | null; lng?: number | null; google_maps_link?: string | null; rasm_url?: string | null; tel?: string | null;
  } | null;
};

export type StoreLite = {
  id: number;
  nomi: string;
  turi: "magazin" | "kafe" | string;
  tarif_turi: "lite" | "pro" | "kafe" | string;
  /** Do'konning 1:1 RASMI (tarixiy nom). */
  logo?: string | null;
  /** Dumaloq logotip. */
  logotip?: string | null;
  ochiq?: boolean;
  manzil?: string | null;
  lokatsiya_lat?: number | null;
  lokatsiya_lng?: number | null;
  sotish_toxtatilgan?: boolean;
  /** Kafe uchun: o'rtacha tayyorlanish vaqti (daqiqa). */
  tayyorlanish_vaqti?: number | null;
};

export type StoreDetail = StoreLite & {
  /** Do'kon rasmlari (6 tagacha), birinchisi asosiy (= logo). */
  rasmlar?: string[];
  boshqaruvchi_ismi?: string | null;
  tel?: string | null;
  ish_vaqti?: string | null;
  yetkazish_rejimi?: string;
  kuryer_narxi?: number;
};

export type Hudud = {
  id: number;
  store_id?: number | null;
  hudud_nomi: string;
  vaqt_oraligi?: string | null;
  boshlanish_soati?: string | null;
  narx: number;
  faol?: boolean;
};

export type PickupPoint = {
  id: number;
  nomi: string;
  manzil: string;
  ish_vaqti?: string | null;
  rasm_url?: string | null;
  lokatsiya_lat?: number | null;
  lokatsiya_lng?: number | null;
  google_maps_link?: string | null;
  holat?: string;
};

export type TolovUsuli = {
  id?: number;
  turi: string;
  nomi: string;
  qiymat?: string | null;
  egasi?: string | null;
  qr_rasm_url?: string | null;
  faol?: boolean;
};

/** Tovar holati belgisi (magazin tovarlari uchun). */
export function holatBelgisi(p: Pick<Product, "holat_turi">): { text: string; tone: "ok" | "warn" | "bad" } | null {
  const h = (p.holat_turi || "yangi").toLowerCase();
  if (h === "yangi") return { text: "🆕 Yangi", tone: "ok" };
  if (h === "bu" || h === "b/u" || h === "b_u" || h === "ishlatilgan") return { text: "🔄 B/U", tone: "warn" };
  return { text: "⚠️ Kamchiligi bor", tone: "bad" };
}

export const HOLAT_TURLARI = [
  { key: "yangi", label: "🆕 Yangi" },
  { key: "bu", label: "🔄 B/U" },
  { key: "kamchilik", label: "⚠️ Kamchiligi bor" },
];

export const TAOM_KATEGORIYALARI = ["Milliy taom", "Pitsa", "Fast-food", "Ichimlik", "Shirinlik"];

/** Mahsulotni sotib olib bo'lmasligi sababi (null = mumkin). */
export function sotibBolmaydi(p: Product, kafeOchiq = true): string | null {
  if (p.sotish_toxtatilgan) return "Hozircha sotish to'xtatilgan";
  if (p.stop_list) return "Tugadi";
  if (!kafeOchiq) return "Kafe hozir yopiq";
  if (p.miqdor != null && p.miqdor <= 0) return "Omborda qolmagan";
  return null;
}

export function effPrice(p: Product): number {
  return p.sotuv_narxi != null ? p.sotuv_narxi : p.narxi;
}

/** O'lchov birliklari: kalit → qisqa yozuv. «dona» — standart. */
export const BIRLIKLAR: { key: string; label: string; misol: string }[] = [
  { key: "dona", label: "dona", misol: "Kiyim, telefon" },
  { key: "kg", label: "kg", misol: "Meva, go'sht" },
  { key: "g", label: "gramm", misol: "Ziravor, oltin" },
  { key: "l", label: "litr", misol: "Sut, yog'" },
  { key: "ml", label: "ml", misol: "Atir, quyma" },
  { key: "m", label: "metr", misol: "Mato, kabel" },
  { key: "sm", label: "sm", misol: "Lenta" },
  { key: "m2", label: "m²", misol: "Kafel, gilam" },
  { key: "juft", label: "juft", misol: "Poyabzal, paypoq" },
  { key: "quti", label: "quti", misol: "Ulgurji" },
  { key: "paket", label: "paket", misol: "Ulgurji" },
];
export function birlikYozuvi(b?: string | null): string {
  if (!b || b === "dona") return "dona";
  return BIRLIKLAR.find((x) => x.key === b)?.label || b;
}
/** Narx yonidagi «/ ml» kabi qo'shimcha (dona uchun — bo'sh). */
export function birlikQoshimcha(p: Pick<Product, "birlik">): string {
  return p.birlik && p.birlik !== "dona" ? ` / ${birlikYozuvi(p.birlik)}` : "";
}
/** Variant tanlangan bo'lsa uning narxi, aks holda mahsulot narxi (chegirmalar bilan). */
export function variantNarxi(p: Product, variant?: string | null): number {
  const v = variant ? (p.variantlar || []).find((x) => x.nomi === variant) : null;
  if (!v) return effPrice(p);
  return v.sotuv_narxi != null ? v.sotuv_narxi : v.narx;
}
export function qatorNarxi(l: Pick<CartLine, "product" | "variant">): number {
  return variantNarxi(l.product, l.variant);
}
/** Buyurtma qatori: «Black Oud (50 ml, M, qora) × 30 ml». */
export function qatorMatni(m: any): string {
  const tanlov = [m.variant, m.olcham, m.rang].filter(Boolean).join(", ");
  const birlik = m.birlik && m.birlik !== "dona" ? ` ${birlikYozuvi(m.birlik)}` : "";
  return `${m.nomi}${tanlov ? ` (${tanlov})` : ""} × ${m.soni}${birlik}`;
}

/** Nisbiy manzilni (/media/...) to'liq URL'ga aylantiradi. */
export function toliqUrl(u?: string | null): string | null {
  if (!u) return null;
  return u.startsWith("http") ? u : API_URL + u;
}

/** Mahsulotning BIRINCHI rasmi (kartochka uchun). */
export function rasmUrl(p: Product): string | null {
  return toliqUrl(p.rasm_url || (p.rasm_urls && p.rasm_urls[0]) || null);
}

/** Mahsulotning BARCHA rasmlari (karusel uchun, takrorsiz). */
export function rasmlar(p: Product): string[] {
  const hammasi = [p.rasm_url, ...(p.rasm_urls || [])];
  const koringan = new Set<string>();
  const natija: string[] = [];
  for (const u of hammasi) {
    const t = toliqUrl(u);
    if (t && !koringan.has(t)) {
      koringan.add(t);
      natija.push(t);
    }
  }
  return natija;
}

/** Rasm nisbati matnini (masalan "4:3") son nisbatiga aylantiradi. */
export function nisbat(p: Product): number {
  const [w, h] = (p.rasm_nisbati || "1:1").split(":").map(Number);
  return w > 0 && h > 0 ? w / h : 1;
}
