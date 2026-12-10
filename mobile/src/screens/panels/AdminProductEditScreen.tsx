/**
 * Admin — mahsulot qo'shish/tahrirlash formasi (4.1).
 * route.params.product bo'lsa tahrir; bo'lmasa yangi.
 *
 * Narx bo'limi sodda: avval «Qanday sotasiz?» — 3 usuldan biri, keyin faqat o'sha usulning maydonlari:
 *  • 🏷 Bitta narx — ko'ylak, telefon (birlik = dona).
 *  • 📏 Har xil hajm/o'lcham — har xil narx (30 ml — 2 400, 50 ml — 4 000...). Xaridor variantni tanlaydi.
 *  • ⚖️ O'lchab sotaman — 1 ml / 1 kg / 1 metr narxi + eng kamida qancha.
 * Chegirma: foiz YOKI yangi narx yoziladi — ikkinchisi o'zi hisoblanadi.
 * «Xaridor shunday ko'radi» — katalogdagi ko'rinish jonli.
 * O'lcham/rang, ombor, rasm formati, mahfiy — «Qo'shimcha» ichida (yopiq).
 */
import React, { useEffect, useState } from "react";
import { View, StyleSheet, TextInput, ScrollView, TouchableOpacity, Alert, Image } from "react-native";
import { Text } from "../../ui/Matn";
import { Ionicons } from "../../ui/Ikonka";
import * as ImagePicker from "expo-image-picker";
import { api, API_URL, authHeader, xatoMatni, money } from "../../api";
import { birlikYozuvi } from "../../types";
import { colors, radius, spacing, font } from "../../theme";
import { Btn } from "./PanelUI";

type Rejim = "bitta" | "variant" | "olchab";

/** «1 200 000» / «1,200» kabi yozuvdan son. Bo'sh yoki noto'g'ri — NaN. */
function son(t: string): number {
  const toza = t.replace(/[\s,]/g, "");
  return toza === "" ? NaN : Number(toza);
}
function yaxlit(n: number): number {
  return Math.round(n * 100) / 100;
}
function chegirmali(asl: number, foiz: number): number {
  return yaxlit(asl * (100 - foiz) / 100);
}

export default function AdminProductEditScreen({ route, navigation }: any) {
  const { storeId, product } = route.params || {};
  const edit = !!product;
  // 🎁 Sovg'a aksiyasi faolmi — narx oshirish / chegirma olib tashlashdan oldin ogohlantirish uchun.
  const [aksiyaFaol, setAksiyaFaol] = useState(false);
  useEffect(() => {
    if (!edit || !storeId) return;
    api<any>(`/api/admin/stores/${storeId}/aksiya`).then((r) => setAksiyaFaol(!!(r.ok && r.data?.faol)));
  }, [edit, storeId]);
  const [nomi, setNomi] = useState(product?.nomi || "");
  const [narxi, setNarxi] = useState(product && !product?.variantlar?.length ? String(product.narxi) : "");
  const [olcham, setOlcham] = useState(product?.olcham || "");
  const [rang, setRang] = useState(product?.rang || "");
  const [tavsif, setTavsif] = useState(product?.tavsif || "");
  const [kategoriya, setKategoriya] = useState(product?.kategoriya || "");
  // Ko'p rasm: birinchisi asosiy (kartochkada ko'rinadi), qolganlari karuselda.
  const [suratlar, setSuratlar] = useState<string[]>(() => {
    const b = product?.rasm_url ? [product.rasm_url] : [];
    const q = (product?.rasm_urls || []).filter((u: string) => u !== product?.rasm_url);
    return [...b, ...q];
  });
  const [nisbat, setNisbat] = useState<string>(product?.rasm_nisbati || "1:1");
  const [muddat, setMuddat] = useState<string | null>(product?.skidka_muddati || null);
  const [miqdor, setMiqdor] = useState(product?.miqdor != null ? String(product.miqdor) : "");
  const [mahfiy, setMahfiy] = useState(product?.korinish === "mahfiy");
  const [busy, setBusy] = useState(false);
  const [yuklanmoqda, setYuklanmoqda] = useState<{ jami: number; tayyor: number } | null>(null);

  // ── Narx: qanday sotiladi ──
  const [rejim, setRejim] = useState<Rejim>(() =>
    product?.variantlar?.length ? "variant" : product?.birlik && product.birlik !== "dona" ? "olchab" : "bitta");
  const [birlik, setBirlik] = useState<string>(product?.birlik && product.birlik !== "dona" ? product.birlik : "ml");
  const [birlikOchiq, setBirlikOchiq] = useState(false);
  const [qadam, setQadam] = useState(product?.qadam ? String(product.qadam) : "");
  const [variantTuri, setVariantTuri] = useState<string>(product?.variant_turi || "Hajmi");
  const [variantlar, setVariantlar] = useState<{ nomi: string; narx: string }[]>(
    () => (product?.variantlar || []).map((v: any) => ({ nomi: String(v.nomi), narx: String(v.narx) })));

  // ── Chegirma: foiz yoki yangi narx ──
  const [chegirmaBor, setChegirmaBor] = useState(!!product?.skidka_foizi);
  const [skidka, setSkidka] = useState(product?.skidka_foizi ? String(product.skidka_foizi) : "");
  const [yangiNarx, setYangiNarx] = useState(() =>
    product?.skidka_foizi && !product?.variantlar?.length ? String(chegirmali(Number(product.narxi), product.skidka_foizi)) : "");

  const [qoshimchaOchiq, setQoshimchaOchiq] = useState(
    () => !!(product?.olcham || product?.rang || product?.miqdor != null || product?.korinish === "mahfiy"));

  const haqiqiyBirlik = rejim === "olchab" ? birlik : "dona";
  const birlikNomi = birlikYozuvi(haqiqiyBirlik);
  const aslNarx = son(narxi);
  const foiz = chegirmaBor ? Math.min(99, Math.max(0, Math.round(son(skidka) || 0))) : 0;
  const tozaVariantlar = variantlar
    .map((v) => ({ nomi: v.nomi.trim(), narx: son(v.narx) }))
    .filter((v) => v.nomi || !isNaN(v.narx));

  /** Asl narx o'zgarsa — yangi narx foizga qarab qayta hisoblanadi. */
  function aslNarxYoz(t: string) {
    setNarxi(t);
    const a = son(t);
    if (chegirmaBor && foiz > 0 && a > 0) setYangiNarx(String(chegirmali(a, foiz)));
  }
  function foizYoz(t: string) {
    const f = t.replace(/\D/g, "").slice(0, 2);
    setSkidka(f);
    if (aslNarx > 0 && f) setYangiNarx(String(chegirmali(aslNarx, Number(f))));
    else setYangiNarx("");
  }
  function yangiNarxYoz(t: string) {
    setYangiNarx(t);
    const y = son(t);
    if (aslNarx > 0 && y > 0 && y < aslNarx) setSkidka(String(Math.max(1, Math.min(99, Math.round((1 - y / aslNarx) * 100)))));
    else setSkidka("");
  }

  /** Foiz bor, asl narx bor — «Yangi narx» maydonini to'ldirib qo'yadi. */
  function yangiNarxniYangila() {
    const f = Number(skidka) || 0;
    setYangiNarx(aslNarx > 0 && f > 0 ? String(chegirmali(aslNarx, f)) : "");
  }

  function rejimTanla(r: Rejim) {
    setRejim(r);
    if (r === "variant" && variantlar.length === 0) {
      setVariantlar([{ nomi: "", narx: narxi }, { nomi: "", narx: "" }]);
    }
    if (r !== "variant") yangiNarxniYangila();
  }

  /** Nisbiy manzilni (/media/db/1) to'liq URL'ga aylantiradi. */
  function rasmKorinish(u: string) {
    return u.startsWith("http") ? u : API_URL + u;
  }

  /** Bitta rasmni serverga yuklaydi (server uyg'onayotgan bo'lsa bir marta qayta urinadi). */
  async function yuklaBir(asset: ImagePicker.ImagePickerAsset): Promise<string | null> {
    for (let urinish = 0; urinish < 2; urinish++) {
      try {
        const fd = new FormData();
        fd.append("rasm", { uri: asset.uri, name: asset.fileName || "rasm.jpg", type: asset.mimeType || "image/jpeg" } as any);
        const res = await fetch(`${API_URL}/api/media/upload`, { method: "POST", headers: { ...authHeader() }, body: fd });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.url) return data.url as string;
        if (![502, 503, 504].includes(res.status)) return null;
      } catch { /* qayta urinamiz */ }
      await new Promise((ok) => setTimeout(ok, 2500));
    }
    return null;
  }

  /** Kameradan bitta yoki galereyadan birdaniga bir nechta rasm tanlab, yuklaydi (3 tadan parallel). */
  async function rasmTanla(kameradan: boolean) {
    const ruxsat = kameradan
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!ruxsat.granted) {
      return Alert.alert("Ruxsat kerak",
        kameradan ? "Kameraga ruxsat bering." : "Galereyaga ruxsat bering.");
    }
    const joy = 10 - suratlar.length;
    if (joy <= 0) return Alert.alert("Rasmlar", "Ko'pi bilan 10 ta rasm.");
    const natija = kameradan
      ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7,
          allowsMultipleSelection: true, selectionLimit: joy, orderedSelection: true,
        });
    if (natija.canceled || !natija.assets?.length) return;
    const tanlangan = natija.assets.slice(0, joy);
    if (natija.assets.length > joy) Alert.alert("Rasmlar", `Faqat ${joy} tasi qo'shiladi (ko'pi bilan 10 ta).`);

    setYuklanmoqda({ jami: tanlangan.length, tayyor: 0 });
    const natijalar: (string | null)[] = new Array(tanlangan.length).fill(null);
    let navbat = 0;
    const ishchi = async () => {
      while (navbat < tanlangan.length) {
        const i = navbat++;
        natijalar[i] = await yuklaBir(tanlangan[i]);
        setYuklanmoqda((y) => (y ? { ...y, tayyor: y.tayyor + 1 } : y));
      }
    };
    await Promise.all([ishchi(), ishchi(), ishchi()]);
    const urllar = natijalar.filter((u): u is string => !!u);
    setSuratlar((r) => [...r, ...urllar].slice(0, 10));  // tanlangan tartibda
    setYuklanmoqda(null);
    const xato = tanlangan.length - urllar.length;
    if (xato > 0) Alert.alert("Rasmlar", `${xato} ta rasm yuklanmadi. Internetni tekshirib, qayta qo'shing.`);
  }

  function asosiyQil(i: number) {
    if (i === 0) return;
    setSuratlar((r) => [r[i], ...r.filter((_, j) => j !== i)]);
  }

  function variantShablon(tur: string, qiymatlar: string[]) {
    setVariantTuri(tur);
    setVariantlar((v) => {
      const toldirilgan = v.filter((x) => x.nomi.trim() || x.narx.trim());
      const bor = new Set(toldirilgan.map((x) => x.nomi.trim().toLowerCase()));
      return [...toldirilgan, ...qiymatlar.filter((q) => !bor.has(q.toLowerCase())).map((nomi) => ({ nomi, narx: "" }))];
    });
  }

  async function save() {
    if (!nomi.trim()) return Alert.alert("Nomi", "Mahsulot nomini kiriting.");
    let narxNum: number;
    let body_variantlar: { nomi: string; narx: number }[] | null = null;
    if (rejim === "variant") {
      const tv = tozaVariantlar;
      if (tv.length < 1) return Alert.alert("Narxlar", "Kamida bitta hajm/o'lcham va uning narxini yozing.");
      if (tv.some((v) => !v.nomi)) return Alert.alert("Narxlar", "Har bir qatorga nom yozing (masalan: 50 ml).");
      if (tv.some((v) => !(v.narx > 0))) return Alert.alert("Narxlar", "Har bir qatorga narx yozing.");
      if (new Set(tv.map((v) => v.nomi.toLowerCase())).size !== tv.length) return Alert.alert("Narxlar", "Nomlar takrorlanmasin.");
      narxNum = Math.min(...tv.map((v) => v.narx));
      body_variantlar = tv;
    } else {
      narxNum = aslNarx;
      if (!(narxNum > 0)) {
        return Alert.alert("Narxi", rejim === "olchab" ? `1 ${birlikNomi} narxini yozing.` : "Narxini yozing.");
      }
    }
    if (chegirmaBor && !foiz) {
      return Alert.alert("Chegirma", "Chegirma foizini yoki yangi narxni yozing — yoki «Chegirma yo'q» ni tanlang.");
    }
    if (olcham.trim().length > 64) return Alert.alert("O'lchamlar", "O'lchamlar 64 belgidan oshmasin.");
    if (rang.trim().length > 64) return Alert.alert("Ranglar", "Ranglar 64 belgidan oshmasin.");
    const qadamNum = rejim === "olchab" && qadam.trim() ? Math.max(1, Math.floor(Number(qadam) || 1)) : null;
    const body: any = {
      nomi: nomi.trim(),
      narxi: narxNum,
      skidka_foizi: foiz,
      skidka_muddati: foiz ? muddat : null,
      olcham: olcham.trim() || null,
      rang: rang.trim() || null,
      tavsif: tavsif.trim() || null,
      kategoriya: kategoriya.trim() || null,
      rasm_url: suratlar[0] || null,
      rasm_urls: suratlar.length ? suratlar : null,
      rasm_nisbati: nisbat,
      korinish: mahfiy ? "mahfiy" : "ommaviy",
      miqdor: miqdor.trim() === "" ? null : Math.max(0, Number(miqdor) || 0),
      birlik: haqiqiyBirlik,
      qadam: qadamNum,
      variant_turi: body_variantlar ? variantTuri.trim() || "Variant" : null,
      variantlar: body_variantlar,
    };
    if (edit && aksiyaFaol) {
      const eskiSkidka = product.skidka_foizi && (!product.skidka_muddati || new Date(product.skidka_muddati).getTime() > Date.now())
        ? product.skidka_foizi : 0;
      const sabab = [
        narxNum > Number(product.narxi) ? "narxni oshiryapsiz" : "",
        body.skidka_foizi < eskiSkidka ? (body.skidka_foizi ? "chegirmani kamaytiryapsiz" : "chegirmani olib tashlayapsiz") : "",
      ].filter(Boolean).join(" va ");
      if (sabab) {
        return Alert.alert("⚠️ Qimor xavfi",
          `Do'koningizda 🎁 sovg'a aksiyasi ketyapti, siz esa ${sabab}. Bu xaridor sovg'a uchun yashirin qo'shimcha to'laydi degani — ` +
          "qimor xavfi hisoblanadi va ARZON ma'muriyatiga ogohlantirish boradi.", [
            { text: "Bekor qilish", style: "cancel" },
            { text: "Baribir saqlash", style: "destructive", onPress: () => yubor(body) },
          ]);
      }
    }
    yubor(body);
  }

  async function yubor(body: any) {
    setBusy(true);
    const res = edit
      ? await api<any>(`/api/admin/products/${product.id}`, { method: "PATCH", body })
      : await api<any>(`/api/admin/stores/${storeId}/products`, { method: "POST", body });
    setBusy(false);
    if (res.ok) {
      const ogoh = res.data?.ogohlantirish;
      Alert.alert(ogoh ? "⚠️ Saqlandi — ogohlantirish yozildi" : "✅ Saqlandi",
        ogoh ? `${ogoh}\n\nAksiya davomidagi bu o'zgarish ARZON ma'muriyatiga yuborildi.` : edit ? "Mahsulot yangilandi." : "Mahsulot qo'shildi.",
        [{ text: "OK", onPress: () => navigation.goBack() }]);
    } else {
      Alert.alert("Saqlanmadi", xatoMatni(res.status, res.data));
    }
  }

  // ── Xaridor ko'radigan narx (jonli) ──
  const variantNarxlar = tozaVariantlar.filter((v) => v.nomi && v.narx > 0);
  const korinishAsl = rejim === "variant"
    ? (variantNarxlar.length ? Math.min(...variantNarxlar.map((v) => v.narx)) : NaN)
    : aslNarx;
  const korinishSotuv = korinishAsl > 0 && foiz ? chegirmali(korinishAsl, foiz) : korinishAsl;
  const qadamSon = Math.max(1, Math.floor(Number(qadam) || 1));
  const misolMiqdor = qadam.trim() ? qadamSon : (BIRLIK_MISOL[birlik] || 1);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.h}>{edit ? "Mahsulotni tahrirlash" : "Yangi mahsulot"}</Text>

      <Label t="Nomi *" />
      <TextInput style={styles.in} value={nomi} onChangeText={setNomi} placeholder="Masalan: Ko'ylak" />

      <Label t="Kategoriya" />
      <TextInput style={styles.in} value={kategoriya} onChangeText={setKategoriya} placeholder="Masalan: Kiyim, Atir, Meva" />

      {/* ── Rasmlar ── */}
      <Label t={`Rasmlar (${suratlar.length}/10)`} />
      {suratlar.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          style={{ marginBottom: 10 }} contentContainerStyle={{ gap: 10, paddingTop: 6 }}>
          {suratlar.map((u, i) => (
            <TouchableOpacity key={u + i} activeOpacity={0.8} onPress={() => asosiyQil(i)}>
              <Image source={{ uri: rasmKorinish(u) }} style={styles.kichikRasm} resizeMode="cover" />
              {i === 0 && (
                <View style={styles.asosiy}><Text style={styles.asosiyText}>Asosiy</Text></View>
              )}
              <TouchableOpacity style={styles.rasmX} onPress={() => setSuratlar((r) => r.filter((_, j) => j !== i))}>
                <Ionicons name="close" size={13} color="#fff" />
              </TouchableOpacity>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      {suratlar.length < 10 && (
        <View style={styles.rasmTugma}>
          <TouchableOpacity style={styles.rasmBtn} onPress={() => rasmTanla(true)} disabled={!!yuklanmoqda}>
            <Ionicons name="camera-outline" size={24} color={colors.brand} />
            <Text style={styles.rasmText}>Suratga olish</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.rasmBtn} onPress={() => rasmTanla(false)} disabled={!!yuklanmoqda}>
            <Ionicons name="images-outline" size={24} color={colors.brand} />
            <Text style={styles.rasmText}>Galereyadan</Text>
            <Text style={styles.rasmIzoh}>bir nechtasini birdan</Text>
          </TouchableOpacity>
        </View>
      )}
      {!!yuklanmoqda && <Text style={styles.yuklanmoqda}>Rasmlar yuklanmoqda… {yuklanmoqda.tayyor}/{yuklanmoqda.jami}</Text>}
      {suratlar.length > 1 && !yuklanmoqda && <Text style={styles.izoh}>Rasmni bossangiz — u «Asosiy» bo'ladi (katalogda shu ko'rinadi).</Text>}

      {/* ── 1. Qanday sotasiz? ── */}
      <Text style={styles.bolim}>💰 Narx</Text>
      <Text style={styles.savol}>Qanday sotasiz?</Text>
      {REJIMLAR.map((r) => {
        const on = rejim === r.key;
        return (
          <TouchableOpacity key={r.key} activeOpacity={0.85} onPress={() => rejimTanla(r.key)} style={[styles.rejim, on && styles.rejimOn]}>
            <Text style={styles.rejimIkon}>{r.ikon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rejimNom, on && { color: colors.brandDark }]}>{r.nom}</Text>
              <Text style={styles.rejimMisol}>{r.misol}</Text>
            </View>
            <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.radioIch} />}</View>
          </TouchableOpacity>
        );
      })}

      {/* ── 2. Tanlangan usulning maydonlari ── */}
      <View style={styles.narxBlok}>
        {rejim === "bitta" && (
          <>
            <Text style={styles.maydon}>Narxi</Text>
            <NarxInput value={narxi} onChange={aslNarxYoz} />
          </>
        )}

        {rejim === "olchab" && (
          <>
            <Text style={styles.maydon}>Nimada o'lchaysiz?</Text>
            <TouchableOpacity style={styles.tanlov} onPress={() => setBirlikOchiq((v) => !v)}>
              <Text style={styles.tanlovText}>{BIRLIK_NOMI[birlik] || birlikYozuvi(birlik)}</Text>
              <Ionicons name={birlikOchiq ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
            </TouchableOpacity>
            {birlikOchiq && (
              <View style={styles.royxat}>
                {BIRLIK_GURUH.map(([guruh, keys]) => (
                  <View key={guruh} style={{ marginBottom: 6 }}>
                    <Text style={styles.guruh}>{guruh}</Text>
                    <View style={styles.chiplar}>
                      {keys.map((k) => (
                        <TouchableOpacity key={k} onPress={() => { setBirlik(k); setBirlikOchiq(false); }}
                          style={[styles.chip, birlik === k && styles.chipOn]}>
                          <Text style={[styles.chipText, birlik === k && { color: "#fff" }]}>{BIRLIK_NOMI[k] || birlikYozuvi(k)}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            )}

            <Text style={styles.maydon}>1 {birlikNomi} narxi</Text>
            <NarxInput value={narxi} onChange={aslNarxYoz} />

            <Text style={styles.maydon}>Eng kamida qancha sotasiz? <Text style={styles.ixtiyoriy}>(ixtiyoriy)</Text></Text>
            <View style={styles.qatorInput}>
              <TextInput style={[styles.in, { flex: 1 }]} value={qadam} onChangeText={(t) => setQadam(t.replace(/\D/g, ""))}
                keyboardType="number-pad" placeholder={String(BIRLIK_MISOL[birlik] || 1)} />
              <Text style={styles.qoshimchaSuffix}>{birlikNomi}</Text>
            </View>
            <Text style={styles.izoh}>
              {qadam.trim() && qadamSon > 1
                ? `Xaridor ${qadamSon}, ${qadamSon * 2}, ${qadamSon * 3} ${birlikNomi}… qilib oladi.`
                : `Bo'sh qolsa — 1 ${birlikNomi} dan boshlab oladi.`}
              {aslNarx > 0 ? `  Masalan: ${misolMiqdor} ${birlikNomi} = ${money(yaxlit(korinishSotuv * misolMiqdor))} som.` : ""}
            </Text>
          </>
        )}

        {rejim === "variant" && (
          <>
            <Text style={styles.maydon}>Nima bo'yicha farq qiladi?</Text>
            <View style={styles.chiplar}>
              {VARIANT_TURLARI.map((t) => (
                <TouchableOpacity key={t} onPress={() => setVariantTuri(t)} style={[styles.chip, variantTuri === t && styles.chipOn]}>
                  <Text style={[styles.chipText, variantTuri === t && { color: "#fff" }]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.izoh, { marginTop: 10 }]}>Tez to'ldirish:</Text>
            <View style={[styles.chiplar, { marginTop: 6 }]}>
              {VARIANT_SHABLON.map(([nom, tur, qiymat]) => (
                <TouchableOpacity key={nom} onPress={() => variantShablon(tur, qiymat)} style={styles.shablon}>
                  <Text style={styles.shablonText}>＋ {nom}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.jadvalBosh}>
              <Text style={[styles.jadvalBoshText, { flex: 1.2 }]}>{variantTuri}</Text>
              <Text style={[styles.jadvalBoshText, { flex: 1 }]}>Narxi (som)</Text>
              <View style={{ width: 28 }} />
            </View>
            {variantlar.map((v, i) => {
              const n = son(v.narx);
              return (
                <View key={i}>
                  <View style={styles.variantQator}>
                    <TextInput style={[styles.in, { flex: 1.2 }]} value={v.nomi} placeholder={VARIANT_PLACEHOLDER[variantTuri] || "Nomi"}
                      onChangeText={(t) => setVariantlar((r) => r.map((x, j) => (j === i ? { ...x, nomi: t } : x)))} maxLength={40} />
                    <TextInput style={[styles.in, { flex: 1 }]} value={v.narx} placeholder="0" keyboardType="numeric"
                      onChangeText={(t) => setVariantlar((r) => r.map((x, j) => (j === i ? { ...x, narx: t } : x)))} />
                    <TouchableOpacity onPress={() => setVariantlar((r) => r.filter((_, j) => j !== i))} hitSlop={8} style={{ width: 28, alignItems: "center" }}>
                      <Ionicons name="trash-outline" size={20} color={colors.sale} />
                    </TouchableOpacity>
                  </View>
                  {foiz > 0 && n > 0 && (
                    <Text style={styles.variantChegirma}>chegirma bilan: {money(chegirmali(n, foiz))} som</Text>
                  )}
                </View>
              );
            })}
            <TouchableOpacity onPress={() => setVariantlar((r) => [...r, { nomi: "", narx: "" }])} style={styles.yanaQosh}>
              <Ionicons name="add-circle-outline" size={20} color={colors.brand} />
              <Text style={styles.yanaQoshText}>Yana qo'shish</Text>
            </TouchableOpacity>
          </>
        )}

        {/* ── 3. Chegirma ── */}
        <Text style={[styles.maydon, { marginTop: 16 }]}>Chegirma</Text>
        <View style={styles.ikkita}>
          {[[false, "Chegirma yo'q"], [true, "Chegirma bor"]].map(([qiymat, nom]) => {
            const on = chegirmaBor === qiymat;
            return (
              <TouchableOpacity key={nom as string} onPress={() => { setChegirmaBor(qiymat as boolean); if (qiymat) yangiNarxniYangila(); }} style={[styles.ikkitaBtn, on && styles.ikkitaOn]}>
                <Text style={[styles.ikkitaText, on && { color: "#fff" }]}>{nom as string}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {chegirmaBor && (
          <>
            <View style={[styles.qatorInput, { marginTop: 10 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.kichikLabel}>Necha foiz</Text>
                <View style={styles.qatorInput}>
                  <TextInput style={[styles.in, { flex: 1 }]} value={skidka} onChangeText={foizYoz} keyboardType="number-pad" placeholder="10" />
                  <Text style={styles.qoshimchaSuffix}>%</Text>
                </View>
              </View>
              {rejim !== "variant" && (
                <>
                  <Text style={styles.yoki}>yoki</Text>
                  <View style={{ flex: 1.3 }}>
                    <Text style={styles.kichikLabel}>Yangi narx</Text>
                    <View style={styles.qatorInput}>
                      <TextInput style={[styles.in, { flex: 1 }]} value={yangiNarx} onChangeText={yangiNarxYoz} keyboardType="numeric"
                        placeholder={aslNarx > 0 ? String(chegirmali(aslNarx, 10)) : "0"} editable={aslNarx > 0} />
                      <Text style={styles.qoshimchaSuffix}>som</Text>
                    </View>
                  </View>
                </>
              )}
            </View>
            {rejim !== "variant" && !(aslNarx > 0) && <Text style={styles.izoh}>Avval narxni yozing.</Text>}
            {rejim !== "variant" && aslNarx > 0 && son(yangiNarx) >= aslNarx && (
              <Text style={[styles.izoh, { color: colors.sale }]}>Yangi narx {money(aslNarx)} somdan kam bo'lishi kerak.</Text>
            )}
            {korinishAsl > 0 && foiz > 0 && (
              <View style={styles.natija}>
                <Text style={styles.natijaEski}>{money(korinishAsl)}</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.store} />
                <Text style={styles.natijaYangi}>{money(korinishSotuv)} som</Text>
                <View style={styles.foizBelgi}><Text style={styles.foizBelgiText}>−{foiz}%</Text></View>
              </View>
            )}
            {rejim !== "variant" && foiz > 0 && son(yangiNarx) > 0 && Math.abs(son(yangiNarx) - korinishSotuv) >= 1 && (
              <Text style={styles.izoh}>Chegirma butun foizda bo'ladi, shuning uchun aniq narx: {money(korinishSotuv)} som.</Text>
            )}
            {foiz > 0 && (
              <>
                <Text style={[styles.kichikLabel, { marginTop: 12 }]}>Qachongacha?</Text>
                <View style={styles.chiplar}>
                  <TouchableOpacity onPress={() => setMuddat(null)} style={[styles.chip, !muddat && styles.chipOn]}>
                    <Text style={[styles.chipText, !muddat && { color: "#fff" }]}>Muddatsiz</Text>
                  </TouchableOpacity>
                  {MUDDATLAR.map(([nom, kun]) => {
                    const iso = new Date(Date.now() + kun * 86400000).toISOString();
                    const on = !!muddat && Math.abs(new Date(muddat).getTime() - new Date(iso).getTime()) < 3600000;
                    return (
                      <TouchableOpacity key={nom} onPress={() => setMuddat(iso)} style={[styles.chip, on && styles.chipSale]}>
                        <Text style={[styles.chipText, on && { color: "#fff" }]}>{nom}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={styles.izoh}>
                  {muddat
                    ? `Xaridorga taymer ko'rinadi: ${new Date(muddat).toLocaleString("en-GB")} gacha.`
                    : "Muddat qo'yilsa, xaridorga sanovchi taymer chiqadi — xarid tezlashadi."}
                </Text>
              </>
            )}
          </>
        )}
      </View>

      {/* ── 4. Xaridor shunday ko'radi ── */}
      <Text style={styles.savol}>👀 Xaridor shunday ko'radi</Text>
      <View style={styles.preview}>
        {suratlar[0] ? (
          <Image source={{ uri: rasmKorinish(suratlar[0]) }} style={styles.previewRasm} resizeMode="cover" />
        ) : (
          <View style={[styles.previewRasm, styles.previewBosh]}>
            <Ionicons name="image-outline" size={28} color={colors.textFaint} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.previewNom} numberOfLines={2}>{nomi.trim() || "Mahsulot nomi"}</Text>
          {korinishAsl > 0 ? (
            <>
              <View style={styles.previewNarxQator}>
                <Text style={styles.previewNarx}>
                  {money(korinishSotuv)} som{rejim === "variant" && variantNarxlar.length > 1 ? " dan" : ""}
                  {rejim === "olchab" ? <Text style={styles.previewBirlik}> / {birlikNomi}</Text> : null}
                </Text>
                {foiz > 0 && <View style={styles.foizBelgi}><Text style={styles.foizBelgiText}>−{foiz}%</Text></View>}
              </View>
              {foiz > 0 && <Text style={styles.previewEski}>{money(korinishAsl)} som</Text>}
              {rejim === "olchab" && qadam.trim() && qadamSon > 1 && (
                <Text style={styles.previewIzoh}>Eng kamida {qadamSon} {birlikNomi} — {money(yaxlit(korinishSotuv * qadamSon))} som</Text>
              )}
              {rejim === "variant" && variantNarxlar.length > 0 && (
                <View style={[styles.chiplar, { marginTop: 6 }]}>
                  {variantNarxlar.slice(0, 6).map((v) => (
                    <View key={v.nomi} style={styles.previewVariant}>
                      <Text style={styles.previewVariantText}>{v.nomi} · {money(foiz ? chegirmali(v.narx, foiz) : v.narx)}</Text>
                    </View>
                  ))}
                </View>
              )}
            </>
          ) : (
            <Text style={styles.previewIzoh}>Narxni yozing — shu yerda ko'rinadi.</Text>
          )}
        </View>
      </View>

      <Label t="Tavsif" />
      <TextInput style={[styles.in, { height: 90, textAlignVertical: "top" }]} value={tavsif}
        onChangeText={setTavsif} placeholder="Mahsulot haqida..." multiline />

      {/* ── 5. Qo'shimcha ── */}
      <TouchableOpacity style={styles.qoshimchaBosh} onPress={() => setQoshimchaOchiq((v) => !v)}>
        <View style={{ flex: 1 }}>
          <Text style={styles.qoshimchaNom}>Qo'shimcha sozlamalar</Text>
          <Text style={styles.izoh0}>O'lcham va rang, ombordagi soni, rasm formati, mahfiy</Text>
        </View>
        <Ionicons name={qoshimchaOchiq ? "chevron-up" : "chevron-down"} size={20} color={colors.textMuted} />
      </TouchableOpacity>
      {qoshimchaOchiq && (
        <View style={styles.qoshimchaBlok}>
          <Text style={styles.kichikLabel}>O'lchamlar / razmerlar — narx bir xil (vergul bilan)</Text>
          <View style={[styles.chiplar, { marginBottom: 8 }]}>
            {OLCHAM_SHABLON.map(([nom, qiymat]) => (
              <TouchableOpacity key={nom} onPress={() => setOlcham(qiymat)} style={styles.shablon}>
                <Text style={styles.shablonText}>{nom}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput style={styles.in} value={olcham} onChangeText={setOlcham} placeholder="S,M,L yoki 38,39,40" maxLength={64} />
          <Text style={styles.izoh}>Narxi har xil bo'lsa — yuqorida «Har xil hajm/o'lcham — har xil narx» ni tanlang.</Text>

          <Text style={[styles.kichikLabel, { marginTop: 14 }]}>Ranglar (vergul bilan)</Text>
          <TextInput style={styles.in} value={rang} onChangeText={setRang} placeholder="qora,oq,ko'k" maxLength={64} />

          <Text style={[styles.kichikLabel, { marginTop: 14 }]}>Omborda nechta {birlikNomi} bor (bo'sh = cheksiz)</Text>
          <TextInput style={styles.in} value={miqdor} onChangeText={setMiqdor} keyboardType="numeric" placeholder="cheksiz" />

          <Text style={[styles.kichikLabel, { marginTop: 14 }]}>Rasm formati</Text>
          <View style={styles.chiplar}>
            {[["1:1", "Kvadrat"], ["4:3", "Gorizontal"], ["3:4", "Vertikal"], ["16:9", "Keng"], ["9:16", "Baland"]].map(([k, nom]) => (
              <TouchableOpacity key={k} onPress={() => setNisbat(k)} style={[styles.chip, nisbat === k && styles.chipOn]}>
                <Text style={[styles.chipText, nisbat === k && { color: "#fff" }]}>{nom} · {k}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={styles.check} onPress={() => setMahfiy((v) => !v)}>
            <View style={[styles.box, mahfiy && styles.boxOn]}>
              {mahfiy && <Text style={{ color: "#fff", fontWeight: "900" }}>✓</Text>}
            </View>
            <Text style={styles.checkText}>🔒 Mahfiy mahsulot (faqat kod bilan)</Text>
          </TouchableOpacity>
        </View>
      )}

      <Btn label={busy ? "Saqlanmoqda..." : yuklanmoqda ? "Rasmlar yuklanmoqda…" : "Saqlash"} onPress={save}
        disabled={busy || !!yuklanmoqda} style={{ marginTop: spacing.lg }} />
    </ScrollView>
  );
}

function NarxInput({ value, onChange }: { value: string; onChange: (t: string) => void }) {
  const n = son(value);
  return (
    <>
      <View style={styles.qatorInput}>
        <TextInput style={[styles.in, styles.narxIn, { flex: 1 }]} value={value} onChangeText={onChange} keyboardType="numeric" placeholder="0" />
        <Text style={styles.qoshimchaSuffix}>som</Text>
      </View>
      {n >= 1000 && <Text style={styles.izoh}>{money(n)} som</Text>}
    </>
  );
}

const REJIMLAR: { key: Rejim; ikon: string; nom: string; misol: string }[] = [
  { key: "bitta", ikon: "🏷", nom: "Bitta narx", misol: "Ko'pchilik tovarlar. Masalan: ko'ylak — 120 000 som" },
  { key: "variant", ikon: "📏", nom: "Har xil hajm/o'lcham — har xil narx", misol: "Masalan: 30 ml — 24 000, 50 ml — 40 000 som" },
  { key: "olchab", ikon: "⚖️", nom: "O'lchab sotaman (kg, litr, ml, metr)", misol: "Masalan: 1 ml — 800 som, xaridor o'zi miqdorini tanlaydi" },
];

/** O'lchab sotish uchun birliklar (dona — «Bitta narx»da). */
const BIRLIK_GURUH: [string, string[]][] = [
  ["Hajm", ["ml", "l"]],
  ["Og'irlik", ["g", "kg"]],
  ["Uzunlik / yuza", ["sm", "m", "m2"]],
  ["Qadoq", ["juft", "quti", "paket"]],
];
const BIRLIK_NOMI: Record<string, string> = {
  ml: "ml (millilitr)", l: "litr", g: "gramm", kg: "kg (kilogramm)", sm: "sm (santimetr)",
  m: "metr", m2: "m² (kvadrat metr)", juft: "juft", quti: "quti", paket: "paket",
};
/** Misol miqdor — «Masalan: 30 ml = …» hisobi uchun. */
const BIRLIK_MISOL: Record<string, number> = { ml: 10, l: 1, g: 100, kg: 1, sm: 50, m: 1, m2: 1, juft: 1, quti: 1, paket: 1 };

const VARIANT_TURLARI = ["Hajmi", "Og'irligi", "O'lchami", "Uzunligi", "Turi", "Soni"];
const VARIANT_PLACEHOLDER: Record<string, string> = {
  "Hajmi": "50 ml", "Og'irligi": "500 g", "O'lchami": "40×60", "Uzunligi": "5 m", "Turi": "Oddiy", "Soni": "10 dona",
};
const VARIANT_SHABLON: [string, string, string[]][] = [
  ["Atir (ml)", "Hajmi", ["10 ml", "30 ml", "50 ml", "100 ml"]],
  ["Litr", "Hajmi", ["0.5 l", "1 l", "1.5 l", "5 l"]],
  ["Gramm / kg", "Og'irligi", ["250 g", "500 g", "1 kg"]],
  ["Metr", "Uzunligi", ["1 m", "5 m", "10 m"]],
  ["Qadoq (dona)", "Soni", ["1 dona", "5 dona", "10 dona"]],
];

const MUDDATLAR: [string, number][] = [["1 kun", 1], ["3 kun", 3], ["1 hafta", 7], ["1 oy", 30]];

const OLCHAM_SHABLON: [string, string][] = [
  ["👕 Kiyim", "XS,S,M,L,XL,XXL"],
  ["👖 Shim (o'lcham)", "44,46,48,50,52,54"],
  ["👟 Poyabzal", "36,37,38,39,40,41,42,43,44"],
  ["🧒 Bolalar (bo'y)", "92,98,104,110,116,122,128"],
  ["💍 Uzuk", "16,17,18,19,20"],
  ["🛏 Choyshab", "1.5 kishilik,2 kishilik,Evro"],
];

function Label({ t }: { t: string }) {
  return <Text style={styles.label}>{t}</Text>;
}

const styles = StyleSheet.create({
  h: { fontSize: font.h1, fontWeight: "800", color: colors.text, marginBottom: spacing.md },
  label: { color: colors.textMuted, marginTop: spacing.md, marginBottom: 6, fontWeight: "600" },
  kichikLabel: { color: colors.textMuted, marginBottom: 6, fontWeight: "600", fontSize: 12 },
  in: {
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.secondaryBg,
    borderRadius: radius.sm, padding: 12, color: colors.text,
  },
  narxIn: { fontSize: 18, fontWeight: "800" },
  izoh: { color: colors.textMuted, fontSize: 12, marginTop: 6, lineHeight: 17 },
  izoh0: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  ixtiyoriy: { color: colors.textFaint, fontWeight: "500" },

  bolim: { fontSize: font.h2, fontWeight: "800", color: colors.text, marginTop: spacing.xl },
  savol: { fontSize: font.h3, fontWeight: "800", color: colors.text, marginTop: spacing.lg, marginBottom: 8 },
  rejim: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 14, marginBottom: 8,
    borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.bg,
  },
  rejimOn: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  rejimIkon: { fontSize: 26 },
  rejimNom: { fontWeight: "800", color: colors.text, fontSize: 15 },
  rejimMisol: { color: colors.textMuted, fontSize: 12, marginTop: 3, lineHeight: 16 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: colors.brand },
  radioIch: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.brand },

  narxBlok: { padding: 14, borderRadius: radius.md, backgroundColor: colors.bgSoft, borderWidth: 1, borderColor: colors.lineSoft, marginTop: 4 },
  maydon: { fontWeight: "800", color: colors.text, marginBottom: 6, marginTop: 10 },
  qatorInput: { flexDirection: "row", alignItems: "center", gap: 8 },
  qoshimchaSuffix: { color: colors.textMuted, fontWeight: "700", minWidth: 28 },
  tanlov: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg, borderRadius: radius.sm, padding: 12,
  },
  tanlovText: { fontWeight: "800", color: colors.text, fontSize: 15 },
  royxat: { marginTop: 8, padding: 10, borderRadius: radius.sm, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line },
  guruh: { color: colors.textFaint, fontSize: 11, fontWeight: "700", marginBottom: 4 },

  chiplar: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.secondaryBg },
  chipOn: { backgroundColor: colors.text },
  chipSale: { backgroundColor: colors.sale },
  chipText: { fontWeight: "700", color: colors.text, fontSize: 12 },
  shablon: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
  shablonText: { color: colors.text, fontSize: 12, fontWeight: "700" },

  jadvalBosh: { flexDirection: "row", gap: 8, marginTop: 14, marginBottom: 6 },
  jadvalBoshText: { color: colors.textMuted, fontSize: 12, fontWeight: "700" },
  variantQator: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  variantChegirma: { color: colors.store, fontSize: 11, fontWeight: "700", marginTop: -2, marginBottom: 6, textAlign: "right", marginRight: 36 },
  yanaQosh: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8 },
  yanaQoshText: { color: colors.brand, fontWeight: "800" },

  ikkita: { flexDirection: "row", gap: 8 },
  ikkitaBtn: { flex: 1, alignItems: "center", paddingVertical: 11, borderRadius: radius.sm, backgroundColor: colors.secondaryBg },
  ikkitaOn: { backgroundColor: colors.text },
  ikkitaText: { fontWeight: "800", color: colors.text },
  yoki: { color: colors.textFaint, fontWeight: "700", marginTop: 18 },
  natija: {
    flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10, padding: 10,
    borderRadius: radius.sm, backgroundColor: colors.storeSoft,
  },
  natijaEski: { color: colors.textMuted, textDecorationLine: "line-through", fontWeight: "700" },
  natijaYangi: { color: colors.store, fontWeight: "900", fontSize: 16 },
  foizBelgi: { backgroundColor: colors.sale, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  foizBelgiText: { color: "#fff", fontWeight: "900", fontSize: 11 },

  preview: {
    flexDirection: "row", gap: 12, padding: 12, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg,
  },
  previewRasm: { width: 84, height: 84, borderRadius: radius.sm, backgroundColor: colors.secondaryBg },
  previewBosh: { alignItems: "center", justifyContent: "center" },
  previewNom: { fontWeight: "700", color: colors.text },
  previewNarxQator: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  previewNarx: { fontWeight: "900", color: colors.text, fontSize: 17 },
  previewBirlik: { fontWeight: "700", color: colors.textMuted, fontSize: 13 },
  previewEski: { color: colors.textFaint, textDecorationLine: "line-through", fontSize: 12, marginTop: 2 },
  previewIzoh: { color: colors.textMuted, fontSize: 12, marginTop: 6 },
  previewVariant: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: colors.secondaryBg },
  previewVariantText: { fontSize: 11, fontWeight: "700", color: colors.text },

  qoshimchaBosh: {
    flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.xl, padding: 14,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.line,
  },
  qoshimchaNom: { fontWeight: "800", color: colors.text },
  qoshimchaBlok: { padding: 14, borderWidth: 1, borderTopWidth: 0, borderColor: colors.line, borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },

  kichikRasm: { width: 96, height: 96, borderRadius: radius.sm, backgroundColor: colors.secondaryBg },
  asosiy: {
    position: "absolute", left: 4, bottom: 4, backgroundColor: colors.store,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6,
  },
  asosiyText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  rasmX: {
    position: "absolute", right: -5, top: -5, width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.sale, alignItems: "center", justifyContent: "center",
  },
  rasmTugma: { flexDirection: "row", gap: 10 },
  rasmBtn: {
    flex: 1, alignItems: "center", gap: 6, paddingVertical: 22,
    borderWidth: 1.5, borderColor: colors.brand, borderStyle: "dashed",
    borderRadius: radius.md,
  },
  rasmText: { color: colors.brand, fontWeight: "700" },
  rasmIzoh: { color: colors.textMuted, fontSize: 11 },
  yuklanmoqda: { color: colors.textMuted, textAlign: "center", marginTop: 8 },
  check: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: spacing.lg },
  box: {
    width: 26, height: 26, borderRadius: 7, borderWidth: 1.5, borderColor: colors.brand,
    alignItems: "center", justifyContent: "center",
  },
  boxOn: { backgroundColor: colors.brand },
  checkText: { color: colors.text, fontWeight: "600" },
});
