/**
 * Yagona super-admin paneli (Moliya va Menejer paneli o'rniga).
 * Bo'limlar: Arizalar, Shikoyatlar, Do'konlar, Mahsulotlar, Tariflar va to'lov usullari,
 * Hududlar va kuryerlar, Statistika va push e'lon.
 * Backend: /api/super-admin/* (routers/super_admin.py).
 */
import React, { useCallback, useEffect, useState } from "react";
import { View, StyleSheet, Alert, Image, TouchableOpacity, Switch, ScrollView } from "react-native";
import { Text } from "../../ui/Matn";
import { Ionicons } from "../../ui/Ikonka";
import { api, authHeader, money, xatoMatni } from "../../api";
import { setYetkazishKesh } from "../../sozlamalar";
import { colors, radius, spacing, font, border } from "../../theme";
import { TolovUsuli, toliqUrl } from "../../types";
import { openUrl } from "../../maps";
import { usePrompt } from "../../ui/Prompt";
import { Input, Chips, Label, PrimaryButton, Badge, sana } from "../../ui/Form";
import { Card, Btn, Empty, Loader, Field } from "./PanelUI";
import { PanelHome, PanelBolim, BolimSarlavha } from "./PanelHome";
import { PaymentMethodsEditor } from "./PaymentMethodsEditor";

type Bolim = null | "arizalar" | "shikoyatlar" | "dokonlar" | "mahsulotlar" | "tariflar" | "hududlar" | "statistika";

/** Hook: GET bilan ro'yxat yuklaydi. */
function useList<T = any>(path: string | null) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!path) return;
    const r = await api<T[]>(path);
    setData(r.ok && Array.isArray(r.data) ? r.data : []);
    setLoading(false);
  }, [path]);
  useEffect(() => { reload(); }, [reload]);
  return { data, loading, reload };
}

async function qil(path: string, method: string, body?: unknown, okText?: string): Promise<boolean> {
  const r = await api(path, { method, body });
  if (r.ok) { if (okText) Alert.alert("✅ " + okText); return true; }
  Alert.alert("Xatolik", xatoMatni(r.status, r.data));
  return false;
}

/** Maxfiy (pasport/chek) rasmlar uchun avtorizatsiya sarlavhali rasm. */
function MaxfiyRasm({ url, label }: { url?: string | null; label: string }) {
  const uri = toliqUrl(url);
  if (!uri) return <View style={[s.rasm, s.rasmBosh]}><Text style={s.tiny}>{label}{"\n"}yo'q</Text></View>;
  return (
    <TouchableOpacity onPress={() => openUrl(uri)} style={{ flex: 1 }}>
      <Image source={{ uri, headers: authHeader() }} style={s.rasm} resizeMode="cover" />
      <Text style={s.tiny}>{label}</Text>
    </TouchableOpacity>
  );
}

// ───────────────────────── Arizalar ─────────────────────────
function Arizalar() {
  const { data, loading, reload } = useList("/api/super-admin/seller-requests");
  const [busy, setBusy] = useState(false);
  const [ochiq, setOchiq] = useState<number | null>(null);
  const [filtr, setFiltr] = useState<string | null>(null);
  async function qaror(r: any, holat: "tasdiqlandi" | "rad_etildi") {
    setBusy(true);
    const ok = await qil(`/api/super-admin/seller-requests/${r.id}/decision`, "POST", { holat }, holat === "tasdiqlandi" ? "Tasdiqlandi" : "Rad etildi");
    setBusy(false);
    if (ok) { setOchiq(null); reload(); }
  }
  if (loading) return <Loader />;
  if (!data.length) return <Empty text="Ariza yo'q." />;
  const soni = (h: string) => data.filter((r: any) => r.holat === h).length;
  // Boshida: kutilayotganlar bo'lsa — faqat ular, aks holda hammasi.
  const joriy = filtr ?? (soni("kutilmoqda") ? "kutilmoqda" : "hammasi");
  const royxat = joriy === "hammasi" ? data : data.filter((r: any) => r.holat === joriy);
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filtrlar}>
        {([["kutilmoqda", "Kutilmoqda"], ["tasdiqlandi", "Tasdiqlangan"], ["rad_etildi", "Rad etilgan"], ["hammasi", "Hammasi"]] as const)
          .map(([k, nom]) => {
            const on = joriy === k;
            const n = k === "hammasi" ? data.length : soni(k);
            return (
              <TouchableOpacity key={k} onPress={() => setFiltr(k)} style={[s.filtr, on && s.filtrOn]}>
                <Text style={[s.filtrText, on && { color: "#fff" }]}>{nom} · {n}</Text>
              </TouchableOpacity>
            );
          })}
      </ScrollView>
      {!royxat.length && <Empty text="Bu bo'limda ariza yo'q." />}
      {royxat.map((r: any) => (
        <ArizaKarta key={r.id} r={r} ochiq={ochiq === r.id} busy={busy}
          onToggle={() => setOchiq((v) => (v === r.id ? null : r.id))} onQaror={(h) => qaror(r, h)} />
      ))}
    </>
  );
}

const ARIZA_TUR: Record<string, string> = { yangi: "Yangi", yangilash: "Uzaytirish", pro_otish: "Pro'ga o'tish" };
const ARIZA_HOLAT: Record<string, [string, "ok" | "warn" | "bad"]> = {
  kutilmoqda: ["⏳ Kutilmoqda", "warn"], tasdiqlandi: ["✅ Tasdiqlandi", "ok"], rad_etildi: ["❌ Rad etildi", "bad"],
};

/** Yig'ilgan ariza: bitta qator. Strelka bosilsa — barcha ma'lumot, rasmlar va qaror tugmalari ochiladi. */
function ArizaKarta({ r, ochiq, busy, onToggle, onQaror }: {
  r: any; ochiq: boolean; busy: boolean; onToggle: () => void; onQaror: (h: "tasdiqlandi" | "rad_etildi") => void;
}) {
  const h = ARIZA_HOLAT[r.holat] || [r.holat, "warn" as const];
  const kafe = r.dokon_turi === "kafe";
  const toliq = r.tarif_turi === "pro" || r.tarif_turi === "kafe";
  const qator = (ikon: string, matn?: string | null) => (matn ? <Text style={s.muted}>{ikon} {matn}</Text> : null);
  return (
    <View style={[s.ariza, ochiq && s.arizaOchiq]}>
      <TouchableOpacity style={s.arizaBosh} onPress={onToggle} activeOpacity={0.7}>
        <View style={[s.arizaIkon, { backgroundColor: kafe ? colors.storeSoft : colors.brandSoft }]}>
          <Ionicons name={kafe ? "restaurant" : "storefront"} size={20} color={kafe ? colors.store : colors.brand} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.arizaNom} numberOfLines={1}>{r.dokon_nomi}</Text>
          <Text style={s.arizaIzoh} numberOfLines={1}>
            #{r.id} · {ARIZA_TUR[r.sorov_turi] || r.sorov_turi} · {String(r.tarif_turi).toUpperCase()} · {kafe ? "Oshxona" : "Magazin"}
          </Text>
          <Text style={s.arizaIzoh} numberOfLines={1}>{r.fish}{r.sana ? ` · ${sana(r.sana)}` : ""}</Text>
        </View>
        <View style={{ alignItems: "flex-end", gap: 6 }}>
          <View style={[s.holatNuqta, { backgroundColor: h[1] === "ok" ? colors.store : h[1] === "bad" ? colors.sale : colors.warn }]} />
          <Ionicons name={ochiq ? "chevron-up" : "chevron-down"} size={20} color={colors.textMuted} />
        </View>
      </TouchableOpacity>

      {ochiq && (
        <View style={s.arizaIchi}>
          <Badge text={h[0]} tone={h[1]} />
          <View style={{ gap: 3, marginTop: 8 }}>
            {qator("📞", r.tel)}
            {qator("🆔", `ARZON ID #${r.user_id}`)}
            {qator("✉️", r.email)}
            {toliq && qator("👤", r.boshqaruvchi_ismi)}
            {toliq && qator("📍", r.manzil)}
            {toliq && qator("🕘", r.ish_vaqti)}
          </View>
          {(r.dokon_rasm_url || r.logotip_url) && (
            <View style={s.rasmRow}>
              {r.dokon_rasm_url && <MaxfiyRasm url={r.dokon_rasm_url} label={kafe ? "Oshxona rasmi" : "Do'kon rasmi"} />}
              {r.logotip_url && <MaxfiyRasm url={r.logotip_url} label="Logotip" />}
            </View>
          )}
          {r.sorov_turi === "yangi" && (
            <View style={s.rasmRow}>
              <MaxfiyRasm url={r.pasport_oldi_url} label="Pasport oldi" />
              <MaxfiyRasm url={r.pasport_orqa_url} label="Pasport orqa" />
              <MaxfiyRasm url={r.selfi_pasport_url} label="Selfi" />
            </View>
          )}
          <View style={{ marginTop: 10 }}>
            <Label>Obuna cheki</Label>
            {r.chek_rasm_url ? (
              <View style={{ width: "50%" }}><MaxfiyRasm url={r.chek_rasm_url} label="Chek (bosib kattalashtiring)" /></View>
            ) : <Text style={s.muted}>Chek hali yuklanmagan.</Text>}
            {(r.ai_xulosasi || r.ai_ochigan_summa) ? (
              <Text style={s.ai}>🤖 Gemini AI: {r.ai_xulosasi || "—"}{r.ai_ochigan_summa ? ` (summa: ${money(r.ai_ochigan_summa)})` : ""}</Text>
            ) : null}
          </View>
          {r.holat === "kutilmoqda" && (
            <View style={s.row}>
              <Btn label="✅ Tasdiqlash" tone="store" disabled={busy} onPress={() => onQaror("tasdiqlandi")} style={{ flex: 1 }} />
              <Btn label="Rad etish" tone="sale" disabled={busy} onPress={() => onQaror("rad_etildi")} style={{ flex: 1 }} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// ───────────────────────── Shikoyatlar ─────────────────────────
function Shikoyatlar() {
  const { data, loading, reload } = useList("/api/super-admin/complaints");
  const prompt = usePrompt();
  const HOLAT: Record<string, [string, "ok" | "warn" | "bad"]> = {
    yangi: ["🆕 Yangi", "bad"], korilmoqda: ["👀 Ko'rilmoqda", "warn"], hal_qilindi: ["✅ Hal qilindi", "ok"],
  };
  async function javob(c: any) {
    const t = await prompt({ title: `Shikoyat #${c.id} — javob`, message: c.matn, placeholder: "Javobingiz", multiline: true, submitLabel: "Javob berib yopish", defaultValue: c.admin_javobi || "" });
    if (t === null) return;
    if (t.trim().length < 2) return Alert.alert("Javob", "Javob matnini yozing.");
    if (await qil(`/api/super-admin/complaints/${c.id}/reply`, "POST", { admin_javobi: t.trim(), holat: "hal_qilindi" }, "Javob yuborildi")) reload();
  }
  async function korilmoqda(c: any) {
    if (await qil(`/api/super-admin/complaints/${c.id}/reply`, "POST", { admin_javobi: c.admin_javobi || "Shikoyatingiz ko'rib chiqilmoqda.", holat: "korilmoqda" })) reload();
  }
  if (loading) return <Loader />;
  if (!data.length) return <Empty text="Shikoyat yo'q." />;
  return (
    <>
      {data.map((c: any) => {
        const h = HOLAT[c.holat] || [c.holat, "warn" as const];
        const rasm = toliqUrl(c.rasm_url);
        return (
          <Card key={c.id}>
            <View style={s.head}><Text style={s.h3}>#{c.id} · Buyurtma #{c.order_id}</Text><Badge text={h[0]} tone={h[1]} /></View>
            <Text style={s.muted}>Mijoz #{c.user_id} · Do'kon #{c.store_id ?? "—"} · {sana(c.yaratilgan_vaqt)}</Text>
            <Text style={s.body}>{c.matn}</Text>
            {!!rasm && <TouchableOpacity onPress={() => openUrl(rasm)}><Image source={{ uri: rasm, headers: authHeader() }} style={[s.rasm, { height: 140, marginTop: 8 }]} /></TouchableOpacity>}
            {!!c.admin_javobi && <Text style={s.ai}>💬 Javob: {c.admin_javobi}</Text>}
            {c.holat !== "hal_qilindi" && (
              <View style={s.row}>
                <Btn label="Javob yozib yopish" tone="store" onPress={() => javob(c)} style={{ flex: 2 }} />
                {c.holat === "yangi" && <Btn label="Ko'rilmoqda" tone="ghost" onPress={() => korilmoqda(c)} style={{ flex: 1 }} />}
              </View>
            )}
          </Card>
        );
      })}
    </>
  );
}

// ───────────────────────── Do'konlar ─────────────────────────
function Dokonlar() {
  const { data, loading, reload } = useList("/api/super-admin/stores");
  const prompt = usePrompt();

  async function uzaytir(st: any) {
    const t = await prompt({ title: `${st.nomi}: obunani uzaytirish`, message: "Necha kunga? (1–366)", defaultValue: "30", keyboardType: "numeric", submitLabel: "Uzaytirish" });
    if (t === null) return;
    if (await qil(`/api/super-admin/stores/${st.id}/extend`, "POST", { kunlar: Number(t) || 30 }, "Obuna uzaytirildi")) reload();
  }
  async function holat(st: any) {
    const yangi = st.holat === "faol" ? "vaqtincha_toxtatilgan" : "faol";
    if (await qil(`/api/super-admin/stores/${st.id}/status`, "POST", { holat: yangi }, yangi === "faol" ? "Do'kon ochildi" : "Do'kon bloklandi")) reload();
  }
  function ochir(st: any) {
    Alert.alert("Do'konni o'chirish", `${st.nomi} butunlay o'chiriladi. Davom etasizmi?`, [
      { text: "Yo'q", style: "cancel" },
      { text: "O'chirish", style: "destructive", onPress: async () => { if (await qil(`/api/super-admin/stores/${st.id}`, "DELETE", undefined, "O'chirildi")) reload(); } },
    ]);
  }
  async function adminQosh(st: any) {
    const t = await prompt({ title: "Admin qo'shish", message: "ARZON ID yoki Email:", placeholder: "#12 yoki email@...", submitLabel: "Qo'shish" });
    if (!t) return;
    const r = await api<any>(`/api/super-admin/users/lookup?q=${encodeURIComponent(t.trim())}`);
    if (!r.ok || !r.data) return Alert.alert("Topilmadi", xatoMatni(r.status, r.data));
    Alert.alert("Tasdiqlang", `${r.data.ism || r.data.email} (#${r.data.id}) ${st.nomi} admini qilinsinmi?`, [
      { text: "Yo'q", style: "cancel" },
      { text: "Ha", onPress: async () => { if (await qil(`/api/super-admin/stores/${st.id}/admins/${r.data.id}`, "POST", undefined, "Admin qo'shildi")) reload(); } },
    ]);
  }
  async function adminOl(st: any) {
    const t = await prompt({ title: "Adminni olib tashlash", message: `Hozirgi adminlar: ${(st.admin_ids || []).map((i: number) => "#" + i).join(", ") || "—"}\nARZON ID yoki Email:`, submitLabel: "Olib tashlash" });
    if (!t) return;
    const r = await api<any>(`/api/super-admin/users/lookup?q=${encodeURIComponent(t.trim())}`);
    if (!r.ok || !r.data) return Alert.alert("Topilmadi", xatoMatni(r.status, r.data));
    if (await qil(`/api/super-admin/stores/${st.id}/admins/${r.data.id}`, "DELETE", undefined, "Admin olib tashlandi")) reload();
  }

  if (loading) return <Loader />;
  if (!data.length) return <Empty text="Do'kon yo'q." />;
  return (
    <>
      <AksiyaXavflari />
      {data.map((st: any) => (
        <Card key={st.id}>
          <View style={s.head}>
            <Text style={s.h3}>{st.nomi}</Text>
            <Badge text={st.holat === "faol" ? "Faol" : "To'xtatilgan"} tone={st.holat === "faol" ? "ok" : "bad"} />
          </View>
          <Text style={s.muted}>#{st.id} · {st.turi} · {String(st.tarif_turi).toUpperCase()} · limit: {st.mahsulot_limiti ?? "∞"}</Text>
          <Text style={s.muted}>Obuna: {sana(st.obuna_tugashi)} gacha</Text>
          <Text style={s.muted}>Adminlar: {(st.admin_ids || []).map((i: number) => "#" + i).join(", ") || "—"}</Text>
          <View style={s.row}>
            <Btn label="Obuna +" tone="store" onPress={() => uzaytir(st)} style={{ flex: 1 }} />
            <Btn label={st.holat === "faol" ? "Bloklash" : "Ochish"} tone={st.holat === "faol" ? "gold" : "store"} onPress={() => holat(st)} style={{ flex: 1 }} />
          </View>
          <View style={s.row}>
            <Btn label="＋ Admin" tone="ghost" onPress={() => adminQosh(st)} style={{ flex: 1 }} />
            <Btn label="－ Admin" tone="ghost" onPress={() => adminOl(st)} style={{ flex: 1 }} />
            <Btn label="O'chirish" tone="sale" onPress={() => ochir(st)} style={{ flex: 1 }} />
          </View>
        </Card>
      ))}
    </>
  );
}

/** 🎁 Sovg'a aksiyasi davomida narx oshirgan / chegirma olgan do'konlar — qimor xavfi. */
function AksiyaXavflari() {
  const { data } = useList("/api/super-admin/aksiya-ogohlantirishlari");
  if (!data.length) return null;
  return (
    <View style={s.xavf}>
      <Text style={s.xavfSarlavha}>⚠️ Aksiya xavfi ({data.length})</Text>
      <Text style={s.muted}>Sovg'a aksiyasi davomida narx oshirilgan yoki chegirma olib tashlangan.</Text>
      {data.map((a: any) => (
        <View key={a.aksiya_id} style={{ marginTop: 8 }}>
          <Text style={s.h3}>{a.store_nomi} (#{a.store_id}) · {a.holat === "faol" ? "aksiya faol" : "tugagan"}</Text>
          {a.ogohlantirishlar.slice(-3).map((o: any, i: number) => (
            <Text key={i} style={s.xavfQator}>• {sana(o.vaqt)} — {o.matn}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

// ───────────────────────── Mahsulotlar (moderatsiya) ─────────────────────────
function Mahsulotlar() {
  const { data, loading, reload } = useList("/api/super-admin/products");
  function ochir(p: any) {
    Alert.alert("Mahsulotni o'chirish", `${p.nomi} (${p.store_nomi}) o'chirilsinmi?`, [
      { text: "Yo'q", style: "cancel" },
      { text: "O'chirish", style: "destructive", onPress: async () => { if (await qil(`/api/admin/products/${p.id}`, "DELETE", undefined, "O'chirildi")) reload(); } },
    ]);
  }
  if (loading) return <Loader />;
  if (!data.length) return <Empty text="Mahsulot yo'q." />;
  return (
    <>
      {data.map((p: any) => (
        <View key={p.id} style={s.listRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.h3}>{p.nomi}</Text>
            <Text style={s.muted}>{p.store_nomi || `Do'kon #${p.store_id}`} · {money(p.narxi)} so'm{p.kategoriya ? ` · ${p.kategoriya}` : ""}{p.stop_list ? " · Tugadi" : ""}</Text>
          </View>
          <TouchableOpacity onPress={() => ochir(p)} hitSlop={8}><Text style={s.del}>O'chirish</Text></TouchableOpacity>
        </View>
      ))}
    </>
  );
}

// ───────────────────────── Tariflar + platforma to'lov usullari ─────────────────────────
function Tariflar() {
  const { data, loading, reload } = useList("/api/super-admin/tariffs");
  const metodlar = useList<TolovUsuli>("/api/super-admin/payment-methods");
  const [forma, setForma] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);

  async function saqla() {
    if (!forma.nomi.trim()) return Alert.alert("Tarif", "Nomini kiriting.");
    const body = {
      turi: forma.turi, nomi: forma.nomi.trim(),
      mahsulot_limiti: forma.limit.trim() ? Number(forma.limit) : null,
      oylik_narx: Number(forma.narx) || 0, faol: forma.faol, tavsif: (forma.tavsif || "").trim() || null,
    };
    setBusy(true);
    const ok = forma.id
      ? await qil(`/api/super-admin/tariffs/${forma.id}`, "PATCH", { turi: body.turi, nomi: body.nomi, mahsulot_limiti: body.mahsulot_limiti, oylik_narx: body.oylik_narx, faol: body.faol, tavsif: body.tavsif })
      : await qil("/api/super-admin/tariffs", "POST", body);
    setBusy(false);
    if (ok) { setForma(null); reload(); }
  }
  function ochir(t: any) {
    Alert.alert("Tarifni o'chirish", `${t.nomi} o'chirilsinmi?`, [
      { text: "Yo'q", style: "cancel" },
      { text: "O'chirish", style: "destructive", onPress: async () => { if (await qil(`/api/super-admin/tariffs/${t.id}`, "DELETE")) reload(); } },
    ]);
  }
  const bosh = { turi: "lite", nomi: "", limit: "", narx: "0", faol: true, tavsif: "" };

  if (loading || metodlar.loading) return <Loader />;
  return (
    <>
      <Text style={s.h2}>Tariflar</Text>
      {data.map((t: any) => (
        <View key={t.id} style={s.listRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.h3}>{t.nomi} <Text style={s.muted}>({String(t.turi).toUpperCase()})</Text></Text>
            <Text style={s.muted}>{money(t.oylik_narx)} so'm/oy · limit: {t.mahsulot_limiti ?? "∞"}{t.faol ? "" : " · o'chiq"}</Text>
            {!!t.tavsif && <Text style={s.muted} numberOfLines={2}>📝 {t.tavsif}</Text>}
          </View>
          <TouchableOpacity onPress={() => setForma({ id: t.id, turi: String(t.turi).toLowerCase(), nomi: t.nomi, limit: t.mahsulot_limiti != null ? String(t.mahsulot_limiti) : "", narx: String(t.oylik_narx), faol: t.faol, tavsif: t.tavsif || "" })} hitSlop={8}><Text style={s.link}>Tahrir</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => ochir(t)} hitSlop={8} style={{ marginLeft: 12 }}><Text style={s.del}>×</Text></TouchableOpacity>
        </View>
      ))}
      {forma ? (
        <Card>
          <Text style={s.h3}>{forma.id ? "Tarifni tahrirlash" : "Yangi tarif"}</Text>
          {<Chips value={String(forma.turi).toLowerCase()} onChange={(k) => setForma({ ...forma, turi: k })} items={[{ key: "lite", label: "Lite" }, { key: "pro", label: "Pro (magazin yoki oshxona)" }]} />}
          <Input label="Nomi" value={forma.nomi} onChangeText={(v) => setForma({ ...forma, nomi: v })} />
          <Input label="Mahsulot limiti (bo'sh = cheksiz)" value={forma.limit} onChangeText={(v) => setForma({ ...forma, limit: v })} keyboardType="number-pad" />
          <Input label="Oylik narx" value={forma.narx} onChangeText={(v) => setForma({ ...forma, narx: v })} keyboardType="numeric" />
          <Input label="Qisqacha tavsif (sotuvchiga tanlashdan oldin ko'rsatiladi)" value={forma.tavsif}
            onChangeText={(v) => setForma({ ...forma, tavsif: v })} placeholder="Masalan: katalogda o'z sahifangiz va logotipingiz" multiline />
          <View style={s.switchRow}><Text style={s.body}>Faol</Text><Switch value={forma.faol} onValueChange={(v) => setForma({ ...forma, faol: v })} /></View>
          <PrimaryButton label="Saqlash" onPress={saqla} busy={busy} tone="store" />
          <Btn label="Bekor qilish" tone="ghost" onPress={() => setForma(null)} style={{ marginTop: 8 }} />
        </Card>
      ) : <Btn label="＋ Yangi tarif" onPress={() => setForma(bosh)} style={{ marginBottom: 12 }} />}

      <Text style={[s.h2, { marginTop: 20 }]}>Platforma to'lov usullari</Text>
      <Text style={s.muted}>Sotuvchilar obuna to'lovini shu usullarga yuboradi (QR rasm yuklash mumkin).</Text>
      <View style={{ height: 10 }} />
      <PaymentMethodsEditor
        items={metodlar.data}
        onCreate={async (u) => { const ok = await qil("/api/super-admin/payment-methods", "POST", { turi: u.turi, nomi: u.nomi, qiymat: u.qiymat || null, egasi: u.egasi || null, qr_rasm_url: u.qr_rasm_url || null, faol: u.faol !== false }); if (ok) metodlar.reload(); return ok; }}
        onUpdate={async (u) => { const ok = await qil(`/api/super-admin/payment-methods/${u.id}`, "PATCH", { turi: u.turi, nomi: u.nomi, qiymat: u.qiymat || null, egasi: u.egasi || null, qr_rasm_url: u.qr_rasm_url || null, faol: u.faol !== false }); if (ok) metodlar.reload(); return ok; }}
        onDelete={async (u) => { const ok = await qil(`/api/super-admin/payment-methods/${u.id}`, "DELETE"); if (ok) metodlar.reload(); return ok; }}
      />
    </>
  );
}

// ───────────────────────── Hududlar + kuryerlar ─────────────────────────
function Hududlar() {
  const { data, loading, reload } = useList("/api/super-admin/zones");
  const [faqat, setFaqat] = useState(false);
  const [yetkazish, setYetkazish] = useState(false);
  const [forma, setForma] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const prompt = usePrompt();

  useEffect(() => {
    api<any>("/api/super-admin/platform-setting").then((r) => {
      if (r.ok) { setFaqat(!!r.data?.faqat_platforma_kuryeri); setYetkazish(!!r.data?.yetkazish_yoqilgan); }
    });
  }, []);

  function toggleYetkazish(v: boolean) {
    Alert.alert(v ? "Yetkazib berishni yoqish" : "Yetkazib berishni o'chirish",
      v ? "Xaridorlar savatda «Yetkazib berish»ni tanlay oladi, sotuvchilarda yetkazish sozlamasi va kuryer paneli ochiladi."
        : "Yangi buyurtmalar faqat punktdan olib ketiladi. Yo'ldagi buyurtmalarga ta'sir qilmaydi.",
      [{ text: "Bekor", style: "cancel" }, { text: v ? "Yoqish" : "O'chirish", onPress: async () => {
        setYetkazish(v);
        const r = await api("/api/super-admin/yetkazish", { method: "POST", body: { yoqilgan: v } });
        if (!r.ok) { setYetkazish(!v); Alert.alert("Xatolik", xatoMatni(r.status, r.data)); }
        else setYetkazishKesh(v);
      } }]);
  }

  async function togglePlatforma(v: boolean) {
    setFaqat(v);
    const r = await api(`/api/super-admin/platform-setting?faqat_platforma_kuryeri=${v}`, { method: "POST" });
    if (!r.ok) { setFaqat(!v); Alert.alert("Xatolik", xatoMatni(r.status, r.data)); }
  }
  async function saqla() {
    if (!forma.hudud_nomi.trim()) return Alert.alert("Hudud", "Hudud nomini kiriting.");
    const body = { hudud_nomi: forma.hudud_nomi.trim(), vaqt_oraligi: forma.vaqt_oraligi.trim() || null, boshlanish_soati: forma.boshlanish_soati.trim() || null, narx: Number(forma.narx) || 0, faol: forma.faol };
    setBusy(true);
    const ok = forma.id ? await qil(`/api/super-admin/zones/${forma.id}`, "PATCH", body) : await qil("/api/super-admin/zones", "POST", body);
    setBusy(false);
    if (ok) { setForma(null); reload(); }
  }
  function ochir(z: any) {
    Alert.alert("Hududni o'chirish", `${z.hudud_nomi} o'chirilsinmi?`, [
      { text: "Yo'q", style: "cancel" },
      { text: "O'chirish", style: "destructive", onPress: async () => { if (await qil(`/api/super-admin/zones/${z.id}`, "DELETE")) reload(); } },
    ]);
  }
  async function kuryer(qosh: boolean) {
    const t = await prompt({ title: qosh ? "Kuryer tayinlash" : "Kuryerlikni olib tashlash", message: "ARZON ID yoki Email:", placeholder: "#12 yoki email@...", submitLabel: qosh ? "Tayinlash" : "Olib tashlash" });
    if (!t) return;
    const r = await api<any>(`/api/super-admin/users/lookup?q=${encodeURIComponent(t.trim())}`);
    if (!r.ok || !r.data) return Alert.alert("Topilmadi", xatoMatni(r.status, r.data));
    await qil(`/api/super-admin/couriers/${r.data.id}`, qosh ? "POST" : "DELETE", undefined,
      qosh ? `${r.data.ism || r.data.email} kuryer qilindi` : `${r.data.ism || r.data.email} endi kuryer emas`);
  }
  const bosh = { hudud_nomi: "", vaqt_oraligi: "", boshlanish_soati: "", narx: "0", faol: true };

  if (loading) return <Loader />;
  return (
    <>
      <Card>
        <View style={s.switchRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={s.h3}>🚚 Yetkazib berish</Text>
            <Text style={s.muted}>{yetkazish ? "Yoqilgan — xaridorlar kuryer orqali buyurtma bera oladi."
              : "O'chiq — hozircha faqat olib ketish punktidan. Vaqti kelganda shu yerda yoqasiz."}</Text>
          </View>
          <Switch value={yetkazish} onValueChange={toggleYetkazish} />
        </View>
      </Card>

      <Card>
        <View style={s.switchRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={s.h3}>Faqat platforma kuryeri</Text>
            <Text style={s.muted}>Yoqilsa, barcha do'konlar yetkazishni ARZON kuryeri orqali amalga oshiradi.</Text>
          </View>
          <Switch value={faqat} onValueChange={togglePlatforma} />
        </View>
      </Card>

      <Text style={s.h2}>Kuryerlar</Text>
      <View style={s.row}>
        <Btn label="＋ Kuryer tayinlash" tone="store" onPress={() => kuryer(true)} style={{ flex: 1 }} />
        <Btn label="－ Olib tashlash" tone="ghost" onPress={() => kuryer(false)} style={{ flex: 1 }} />
      </View>

      <Text style={[s.h2, { marginTop: 20 }]}>Platforma hududlari</Text>
      {data.length === 0 && <Empty text="Hudud yo'q." />}
      {data.map((z: any) => (
        <View key={z.id} style={s.listRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.h3}>{z.hudud_nomi}</Text>
            <Text style={s.muted}>{z.vaqt_oraligi || "—"}{z.boshlanish_soati ? ` · boshlanish ${z.boshlanish_soati}` : ""} · {money(z.narx)} so'm{z.faol ? "" : " · o'chiq"}</Text>
          </View>
          <TouchableOpacity onPress={() => setForma({ id: z.id, hudud_nomi: z.hudud_nomi, vaqt_oraligi: z.vaqt_oraligi || "", boshlanish_soati: z.boshlanish_soati || "", narx: String(z.narx), faol: z.faol })} hitSlop={8}><Text style={s.link}>Tahrir</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => ochir(z)} hitSlop={8} style={{ marginLeft: 12 }}><Text style={s.del}>×</Text></TouchableOpacity>
        </View>
      ))}
      {forma ? (
        <Card>
          <Text style={s.h3}>{forma.id ? "Hududni tahrirlash" : "Yangi hudud"}</Text>
          <Input label="Hudud nomi" value={forma.hudud_nomi} onChangeText={(v) => setForma({ ...forma, hudud_nomi: v })} />
          <Input label="Soat oralig'i (masalan 14:00–16:00)" value={forma.vaqt_oraligi} onChangeText={(v) => setForma({ ...forma, vaqt_oraligi: v })} />
          <Input label="Boshlanish soati (masalan 14:00)" value={forma.boshlanish_soati} onChangeText={(v) => setForma({ ...forma, boshlanish_soati: v })} />
          <Input label="Yetkazish narxi" value={forma.narx} onChangeText={(v) => setForma({ ...forma, narx: v })} keyboardType="numeric" />
          <View style={s.switchRow}><Text style={s.body}>Faol</Text><Switch value={forma.faol} onValueChange={(v) => setForma({ ...forma, faol: v })} /></View>
          <PrimaryButton label="Saqlash" onPress={saqla} busy={busy} tone="store" />
          <Btn label="Bekor qilish" tone="ghost" onPress={() => setForma(null)} style={{ marginTop: 8 }} />
        </Card>
      ) : <Btn label="＋ Yangi hudud" onPress={() => setForma(bosh)} style={{ marginTop: 6 }} />}
    </>
  );
}

// ───────────────────────── Statistika + push ─────────────────────────
function Statistika() {
  const [r, setR] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<any>("/api/super-admin/reports").then((x) => { if (x.ok) setR(x.data); setLoading(false); }); }, []);

  async function yubor() {
    if (!title.trim() || !body.trim()) return Alert.alert("E'lon", "Sarlavha va matnni kiriting.");
    setBusy(true);
    const x = await api<any>("/api/super-admin/broadcast", { method: "POST", body: { title: title.trim(), body: body.trim() } });
    setBusy(false);
    if (x.ok) { Alert.alert("✅ Yuborilmoqda", `${x.data?.yuboriladi ?? 0} ta qurilmaga.`); setTitle(""); setBody(""); }
    else Alert.alert("Xatolik", xatoMatni(x.status, x.data));
  }
  if (loading) return <Loader />;
  return (
    <>
      <Card>
        <Text style={s.h2}>📊 Umumiy statistika</Text>
        <Field label="Foydalanuvchilar" value={String(r?.users ?? 0)} />
        <Field label="Do'konlar (faol / jami)" value={`${r?.active_stores ?? 0} / ${r?.stores ?? 0}`} />
        <Field label="Mahsulotlar" value={String(r?.products ?? 0)} />
        <Field label="Buyurtmalar" value={String(r?.orders ?? 0)} />
        <Field label="Kutilayotgan arizalar" value={String(r?.pending_seller_requests ?? 0)} />
        <Field label="Ochiq shikoyatlar" value={String(r?.open_complaints ?? 0)} />
        <View style={s.tushum}><Text style={s.muted}>To'lovi tasdiqlangan buyurtmalar</Text><Text style={s.tushumVal}>{money(r?.paid_orders_total ?? 0)} so'm</Text></View>
        {r?.orders_by_status && Object.entries(r.orders_by_status).map(([k, v]) => <Field key={k} label={k} value={String(v)} />)}
      </Card>
      <Card>
        <Text style={s.h2}>📣 Push e'lon yuborish</Text>
        <Input label="Sarlavha" value={title} onChangeText={setTitle} />
        <Input label="Matn" value={body} onChangeText={setBody} multiline />
        <PrimaryButton label="Hammaga yuborish" onPress={yubor} busy={busy} />
      </Card>
    </>
  );
}

// ───────────────────────── Bosh ekran ─────────────────────────
export default function SuperAdminHomeScreen() {
  const [bolim, setBolim] = useState<Bolim>(null);
  const [kutilayotgan, setKutilayotgan] = useState(0);
  const [ochiq, setOchiq] = useState(0);

  useEffect(() => {
    if (bolim !== null) return;
    api<any>("/api/super-admin/reports").then((r) => {
      if (r.ok) { setKutilayotgan(r.data?.pending_seller_requests ?? 0); setOchiq(r.data?.open_complaints ?? 0); }
    });
  }, [bolim]);

  const bolimlar: PanelBolim[] = [
    { key: "arizalar", label: "Arizalar", izoh: "Obuna, pasport, selfi, chek + AI → tasdiqlash", icon: "document-text-outline", rang: colors.brand, son: kutilayotgan },
    { key: "shikoyatlar", label: "Shikoyatlar", izoh: "Ko'rish, javob yozib yopish", icon: "alert-circle-outline", rang: colors.sale, son: ochiq },
    { key: "dokonlar", label: "Do'konlar", izoh: "Obuna uzaytirish, bloklash, adminlar, o'chirish", icon: "storefront-outline", rang: colors.store },
    { key: "mahsulotlar", label: "Mahsulotlar", izoh: "Moderatsiya va o'chirish", icon: "pricetags-outline", rang: colors.info },
    { key: "tariflar", label: "Tariflar va to'lov usullari", izoh: "Lite / Pro / Kafe, platforma to'lov usullari (QR)", icon: "pricetags-outline", rang: colors.gold },
    { key: "hududlar", label: "Hududlar va kuryerlar", izoh: "Hudud jadvali, faqat platforma kuryeri, kuryer tayinlash", icon: "bicycle-outline", rang: colors.info },
    { key: "statistika", label: "Statistika va e'lon", izoh: "Umumiy ko'rsatkichlar, push e'lon", icon: "stats-chart-outline", rang: colors.store },
  ];

  if (bolim === null) {
    return <PanelHome sarlavha="👑 Super-admin" izoh="Platformani boshqarish" bolimlar={bolimlar} onSelect={(k) => setBolim(k as Bolim)} />;
  }
  const sarlavha = bolimlar.find((b) => b.key === bolim)?.label || "";
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgSoft }}>
      <BolimSarlavha matn={sarlavha} onBack={() => setBolim(null)} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
        {bolim === "arizalar" && <Arizalar />}
        {bolim === "shikoyatlar" && <Shikoyatlar />}
        {bolim === "dokonlar" && <Dokonlar />}
        {bolim === "mahsulotlar" && <Mahsulotlar />}
        {bolim === "tariflar" && <Tariflar />}
        {bolim === "hududlar" && <Hududlar />}
        {bolim === "statistika" && <Statistika />}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  xavf: { marginBottom: spacing.md, padding: 14, borderRadius: radius.lg, backgroundColor: colors.saleSoft, borderWidth: 1, borderColor: colors.sale },
  xavfSarlavha: { color: colors.sale, fontWeight: "900", fontSize: font.h3 },
  xavfQator: { color: colors.sale, fontSize: font.small, fontWeight: "700", marginTop: 2 },
  filtrlar: { gap: 8, paddingBottom: spacing.md },
  filtr: { paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: colors.bg, justifyContent: "center", ...border.hair },
  filtrOn: { backgroundColor: colors.text, borderColor: colors.text },
  filtrText: { fontWeight: "800", color: colors.textMuted, fontSize: font.small },
  ariza: { backgroundColor: colors.bg, borderRadius: 18, marginBottom: spacing.sm, ...border.hair, overflow: "hidden" },
  arizaOchiq: { borderColor: colors.brand + "55" },
  arizaBosh: { flexDirection: "row", alignItems: "center", gap: 12, padding: spacing.md },
  arizaIkon: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  arizaNom: { fontWeight: "900", color: colors.text, fontSize: font.body },
  arizaIzoh: { color: colors.textMuted, fontSize: font.small },
  holatNuqta: { width: 9, height: 9, borderRadius: 5 },
  arizaIchi: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, borderTopWidth: 1, borderTopColor: colors.lineSoft, paddingTop: spacing.md },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  h2: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginBottom: 8 },
  h3: { fontSize: font.h3, fontWeight: "800", color: colors.text, flexShrink: 1 },
  body: { color: colors.text, fontSize: font.body, marginTop: 6 },
  muted: { color: colors.textMuted, fontSize: font.small, marginTop: 3 },
  tiny: { color: colors.textMuted, fontSize: font.tiny, textAlign: "center", marginTop: 3 },
  ai: { color: colors.info, fontSize: font.small, marginTop: 8 },
  row: { flexDirection: "row", gap: 8, marginTop: 10 },
  rasmRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  rasm: { width: "100%", height: 90, borderRadius: radius.md, backgroundColor: colors.secondaryBg },
  rasmBosh: { flex: 1, alignItems: "center", justifyContent: "center" },
  listRow: { flexDirection: "row", alignItems: "center", backgroundColor: colors.bg, borderRadius: radius.lg, padding: 14, marginBottom: 10, ...border.hair },
  link: { color: colors.info, fontWeight: "800" },
  del: { color: colors.sale, fontWeight: "800", fontSize: font.body },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  tushum: { marginVertical: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tushumVal: { fontSize: 18, fontWeight: "800", color: colors.gold },
});
