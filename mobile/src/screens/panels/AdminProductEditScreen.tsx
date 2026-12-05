/**
 * Admin — mahsulot qo'shish/tahrirlash formasi (4.1).
 * route.params.product bo'lsa tahrir; bo'lmasa yangi.
 *  • O'lchov birligi (dona, kg, g, l, ml, metr...) — narx «1 birlik uchun», xaridor miqdorni shu birlikda tanlaydi.
 *  • Har xil narxli variantlar (30 ml — 2 400, 50 ml — 4 000...) — xaridor tanlaydi, narx variantdan.
 *  • O'lcham/rang tayyor shablonlar bilan (kiyim, poyabzal, bolalar...). Narx bir xil — faqat tanlov.
 *  • Rasmlar galereyadan birdaniga bir nechta tanlanadi; bosilgan rasm «Asosiy» bo'ladi.
 */
import React, { useEffect, useState } from "react";
import { View, StyleSheet, TextInput, ScrollView, TouchableOpacity, Alert, Image } from "react-native";
import { Text } from "../../ui/Matn";
import { Ionicons } from "../../ui/Ikonka";
import * as ImagePicker from "expo-image-picker";
import { api, API_URL, authHeader, xatoMatni } from "../../api";
import { BIRLIKLAR, birlikYozuvi } from "../../types";
import { colors, radius, spacing, font } from "../../theme";
import { Btn } from "./PanelUI";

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
  const [narxi, setNarxi] = useState(product ? String(product.narxi) : "");
  const [skidka, setSkidka] = useState(product?.skidka_foizi ? String(product.skidka_foizi) : "");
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
  const [birlik, setBirlik] = useState<string>(product?.birlik || "dona");
  const [qadam, setQadam] = useState(product?.qadam ? String(product.qadam) : "");
  const [variantTuri, setVariantTuri] = useState<string>(product?.variant_turi || "Hajmi");
  const [variantlar, setVariantlar] = useState<{ nomi: string; narx: string }[]>(
    () => (product?.variantlar || []).map((v: any) => ({ nomi: String(v.nomi), narx: String(v.narx) })));
  const variantli = variantlar.length > 0;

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

  function variantShablon(qiymatlar: string[]) {
    const bor = new Set(variantlar.map((v) => v.nomi.trim().toLowerCase()));
    setVariantlar((v) => [...v, ...qiymatlar.filter((q) => !bor.has(q.toLowerCase())).map((nomi) => ({ nomi, narx: "" }))]);
  }

  async function save() {
    if (!nomi.trim()) return Alert.alert("Nomi", "Mahsulot nomini kiriting.");
    const tozaVariant = variantlar.map((v) => ({ nomi: v.nomi.trim(), narx: Number(v.narx.replace(/\s/g, "")) }))
      .filter((v) => v.nomi || v.narx);
    if (tozaVariant.some((v) => !v.nomi)) return Alert.alert("Variantlar", "Har bir variantga nom yozing (masalan: 50 ml).");
    if (tozaVariant.some((v) => !v.narx || v.narx <= 0)) return Alert.alert("Variantlar", "Har bir variantga narx yozing.");
    if (new Set(tozaVariant.map((v) => v.nomi.toLowerCase())).size !== tozaVariant.length) return Alert.alert("Variantlar", "Variant nomlari takrorlanmasin.");
    if (olcham.trim().length > 64) return Alert.alert("O'lchamlar", "O'lchamlar 64 belgidan oshmasin.");
    if (rang.trim().length > 64) return Alert.alert("Ranglar", "Ranglar 64 belgidan oshmasin.");
    const narxNum = tozaVariant.length ? Math.min(...tozaVariant.map((v) => v.narx)) : Number(narxi.replace(/\s/g, ""));
    if (!narxNum || narxNum < 0) return Alert.alert("Narxi", "To'g'ri narx kiriting.");
    const qadamNum = birlik !== "dona" && qadam.trim() ? Math.max(1, Math.floor(Number(qadam) || 1)) : null;
    const body: any = {
      nomi: nomi.trim(),
      narxi: narxNum,
      skidka_foizi: skidka ? Math.min(99, Math.max(0, Number(skidka) || 0)) : 0,
      olcham: olcham.trim() || null,
      rang: rang.trim() || null,
      tavsif: tavsif.trim() || null,
      kategoriya: kategoriya.trim() || null,
      rasm_url: suratlar[0] || null,
      rasm_urls: suratlar.length ? suratlar : null,
      rasm_nisbati: nisbat,
      skidka_muddati: muddat,
      korinish: mahfiy ? "mahfiy" : "ommaviy",
      miqdor: miqdor.trim() === "" ? null : Math.max(0, Number(miqdor) || 0),
      birlik,
      qadam: qadamNum,
      variant_turi: tozaVariant.length ? variantTuri.trim() || "Variant" : null,
      variantlar: tozaVariant.length ? tozaVariant : null,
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

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg }}>
      <Text style={styles.h}>{edit ? "Mahsulotni tahrirlash" : "Yangi mahsulot"}</Text>

      <Label t="Nomi *" />
      <TextInput style={styles.in} value={nomi} onChangeText={setNomi} placeholder="Masalan: Ko'ylak" />

      <Label t="Kategoriya" />
      <TextInput style={styles.in} value={kategoriya} onChangeText={setKategoriya} placeholder="Masalan: Kiyim, Elektronika" />

      <Label t="O'lchov birligi — nimada sotasiz?" />
      <View style={styles.nisbatlar}>
        {BIRLIKLAR.map((b) => (
          <TouchableOpacity key={b.key} onPress={() => setBirlik(b.key)} style={[styles.nisbat, birlik === b.key && styles.nisbatOn]}>
            <Text style={[styles.nisbatText, birlik === b.key && styles.nisbatTextOn]}>{b.label}</Text>
            <Text style={[styles.nisbatKod, birlik === b.key && { color: "#fff" }]}>{b.misol}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {!variantli && (
        <>
          <Label t={`Narxi (som) * — 1 ${birlikYozuvi(birlik)} uchun`} />
          <TextInput style={styles.in} value={narxi} onChangeText={setNarxi} keyboardType="numeric" placeholder="0" />
        </>
      )}
      {birlik !== "dona" && (
        <>
          <Label t={`Kamida nechta ${birlikYozuvi(birlik)} sotiladi (ixtiyoriy)`} />
          <TextInput style={styles.in} value={qadam} onChangeText={(t) => setQadam(t.replace(/\D/g, ""))} keyboardType="number-pad"
            placeholder={birlik === "g" ? "Masalan: 100" : birlik === "ml" ? "Masalan: 10" : "1"} />
          <Text style={styles.muddatIzoh}>Xaridor shu miqdordan boshlab, shu qadam bilan oladi (masalan 10 ml, 20 ml, 30 ml…).</Text>
        </>
      )}

      {/* Har xil narxli variantlar */}
      <Label t="Har xil narxli variantlar (ixtiyoriy)" />
      {!variantli ? (
        <TouchableOpacity style={styles.variantQosh} onPress={() => setVariantlar([{ nomi: "", narx: narxi }, { nomi: "", narx: "" }])}>
          <Ionicons name="add-circle-outline" size={20} color={colors.brand} />
          <Text style={styles.variantQoshText}>Variant qo'shish — hajmi, og'irligi, o'lchami bo'yicha har xil narx</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.variantBlok}>
          <View style={styles.nisbatlar}>
            {["Hajmi", "Og'irligi", "O'lchami", "Uzunligi", "Turi", "Soni"].map((t) => (
              <TouchableOpacity key={t} onPress={() => setVariantTuri(t)} style={[styles.chipKichik, variantTuri === t && styles.nisbatOn]}>
                <Text style={[styles.nisbatText, variantTuri === t && styles.nisbatTextOn]}>{t}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={[styles.nisbatlar, { marginTop: 8 }]}>
            {(VARIANT_SHABLON[birlik] || VARIANT_SHABLON.dona).map(([nom, qiymat]) => (
              <TouchableOpacity key={nom} onPress={() => variantShablon(qiymat)} style={styles.shablon}>
                <Text style={styles.shablonText}>＋ {nom}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {variantlar.map((v, i) => (
            <View key={i} style={styles.variantQator}>
              <TextInput style={[styles.in, { flex: 1.2 }]} value={v.nomi} placeholder={birlik === "ml" ? "50 ml" : birlik === "g" ? "500 g" : "Nomi"}
                onChangeText={(t) => setVariantlar((r) => r.map((x, j) => (j === i ? { ...x, nomi: t } : x)))} maxLength={40} />
              <TextInput style={[styles.in, { flex: 1 }]} value={v.narx} placeholder="Narxi" keyboardType="numeric"
                onChangeText={(t) => setVariantlar((r) => r.map((x, j) => (j === i ? { ...x, narx: t } : x)))} />
              <TouchableOpacity onPress={() => setVariantlar((r) => r.filter((_, j) => j !== i))} hitSlop={8} style={{ padding: 4 }}>
                <Ionicons name="trash-outline" size={20} color={colors.sale} />
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity onPress={() => setVariantlar((r) => [...r, { nomi: "", narx: "" }])} style={{ paddingVertical: 8 }}>
            <Text style={styles.variantQoshText}>＋ Yana variant</Text>
          </TouchableOpacity>
          <Text style={styles.muddatIzoh}>Xaridor variantni tanlaydi, narx o'shandan olinadi. Katalogda eng arzon narx «…dan» bo'lib ko'rinadi. Chegirma barcha variantlarga tushadi.</Text>
        </View>
      )}

      <Label t="Chegirma (%)" />
      <TextInput style={styles.in} value={skidka} onChangeText={setSkidka} keyboardType="numeric" placeholder="0" />

      <Label t="O'lchamlar / razmerlar (narx bir xil, vergul bilan)" />
      <View style={[styles.nisbatlar, { marginBottom: 8 }]}>
        {OLCHAM_SHABLON.map(([nom, qiymat]) => (
          <TouchableOpacity key={nom} onPress={() => setOlcham(qiymat)} style={styles.shablon}>
            <Text style={styles.shablonText}>{nom}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TextInput style={styles.in} value={olcham} onChangeText={setOlcham} placeholder="S,M,L yoki 38,39,40" maxLength={64} />

      <Label t="Ranglar (vergul bilan)" />
      <TextInput style={styles.in} value={rang} onChangeText={setRang} placeholder="qora,oq,ko'k" maxLength={64} />

      <Label t={`Omborda nechta ${birlikYozuvi(birlik)} bor (bo'sh = cheksiz)`} />
      <TextInput style={styles.in} value={miqdor} onChangeText={setMiqdor} keyboardType="numeric" placeholder="cheksiz" />

      <Label t={`Mahsulot rasmlari (${suratlar.length}/10)`} />
      {suratlar.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          style={{ marginBottom: 10 }} contentContainerStyle={{ gap: 10 }}>
          {suratlar.map((u, i) => (
            <TouchableOpacity key={u + i} activeOpacity={0.8} onPress={() => asosiyQil(i)}>
              <Image source={{ uri: rasmKorinish(u) }} style={styles.kichikRasm} resizeMode="cover" />
              {i === 0 && (
                <View style={styles.asosiy}><Text style={styles.asosiyText}>Asosiy</Text></View>
              )}
              <TouchableOpacity
                style={styles.rasmX}
                onPress={() => setSuratlar((r) => r.filter((_, j) => j !== i))}
              >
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
      {suratlar.length > 1 && !yuklanmoqda && <Text style={styles.muddatIzoh}>Rasmni bossangiz — u «Asosiy» bo'ladi (katalogda shu ko'rinadi).</Text>}

      <Label t="Rasm formati" />
      <View style={styles.nisbatlar}>
        {[["1:1", "Kvadrat"], ["4:3", "Gorizontal"], ["3:4", "Vertikal"],
          ["16:9", "Keng"], ["9:16", "Baland"]].map(([k, nom]) => (
          <TouchableOpacity key={k} onPress={() => setNisbat(k)}
            style={[styles.nisbat, nisbat === k && styles.nisbatOn]}>
            <Text style={[styles.nisbatText, nisbat === k && styles.nisbatTextOn]}>{nom}</Text>
            <Text style={[styles.nisbatKod, nisbat === k && { color: "#fff" }]}>{k}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {Number(skidka) > 0 && (
        <>
          <Label t="Chegirma qachon tugaydi" />
          <View style={styles.muddatlar}>
            {[["1 kun", 1], ["3 kun", 3], ["1 hafta", 7], ["1 oy", 30]].map(([nom, kun]) => {
              const iso = new Date(Date.now() + (kun as number) * 86400000).toISOString();
              const tanlangan = !!muddat &&
                Math.abs(new Date(muddat).getTime() - new Date(iso).getTime()) < 3600000;
              return (
                <TouchableOpacity key={nom as string} onPress={() => setMuddat(iso)}
                  style={[styles.muddatBtn, tanlangan && styles.muddatOn]}>
                  <Text style={[styles.muddatText, tanlangan && { color: "#fff" }]}>{nom}</Text>
                </TouchableOpacity>
              );
            })}
            {!!muddat && (
              <TouchableOpacity onPress={() => setMuddat(null)} style={styles.muddatBekor}>
                <Text style={styles.muddatBekorText}>Muddatsiz</Text>
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.muddatIzoh}>
            {muddat
              ? `Mijozga taymer ko'rinadi: ${new Date(muddat).toLocaleString("en-GB")} gacha`
              : "Muddat qo'yilsa, mijozda sanovchi taymer chiqadi va xarid tezlashadi."}
          </Text>
        </>
      )}

      <Label t="Tavsif" />
      <TextInput style={[styles.in, { height: 90, textAlignVertical: "top" }]} value={tavsif}
        onChangeText={setTavsif} placeholder="Mahsulot haqida..." multiline />

      <TouchableOpacity style={styles.check} onPress={() => setMahfiy((v) => !v)}>
        <View style={[styles.box, mahfiy && styles.boxOn]}>
          {mahfiy && <Text style={{ color: "#fff", fontWeight: "900" }}>✓</Text>}
        </View>
        <Text style={styles.checkText}>🔒 Mahfiy mahsulot (faqat kod bilan)</Text>
      </TouchableOpacity>

      <Btn label={busy ? "Saqlanmoqda..." : yuklanmoqda ? "Rasmlar yuklanmoqda…" : "Saqlash"} onPress={save} disabled={busy || !!yuklanmoqda} style={{ marginTop: spacing.lg }} />
    </ScrollView>
  );
}

const OLCHAM_SHABLON: [string, string][] = [
  ["👕 Kiyim", "XS,S,M,L,XL,XXL"],
  ["👖 Shim (o'lcham)", "44,46,48,50,52,54"],
  ["👟 Poyabzal", "36,37,38,39,40,41,42,43,44"],
  ["🧒 Bolalar (bo'y)", "92,98,104,110,116,122,128"],
  ["💍 Uzuk", "16,17,18,19,20"],
  ["🛏 Choyshab", "1.5 kishilik,2 kishilik,Evro"],
];

const VARIANT_SHABLON: Record<string, [string, string[]][]> = {
  ml: [["Atir", ["10 ml", "30 ml", "50 ml", "100 ml"]], ["Ichimlik", ["250 ml", "500 ml"]]],
  l: [["Hajm", ["0.5 l", "1 l", "1.5 l", "5 l"]]],
  g: [["Og'irlik", ["100 g", "250 g", "500 g", "1 kg"]]],
  kg: [["Og'irlik", ["0.5 kg", "1 kg", "2 kg", "5 kg"]]],
  m: [["Uzunlik", ["1 m", "5 m", "10 m"]]],
  dona: [["Qadoq", ["1 dona", "5 dona", "10 dona"]], ["Hajm", ["30 ml", "50 ml", "100 ml"]], ["Og'irlik", ["250 g", "500 g", "1 kg"]]],
};

function Label({ t }: { t: string }) {
  return <Text style={styles.label}>{t}</Text>;
}

const styles = StyleSheet.create({
  variantQosh: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: radius.md,
    borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.brand },
  variantQoshText: { color: colors.brand, fontWeight: "700", flex: 1 },
  variantBlok: { padding: 12, borderRadius: radius.md, backgroundColor: colors.bgSoft, gap: 8 },
  variantQator: { flexDirection: "row", alignItems: "center", gap: 8 },
  chipKichik: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.secondaryBg },
  shablon: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
  shablonText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  rasmIzoh: { color: colors.textMuted, fontSize: 11 },
  h: { fontSize: font.h1, fontWeight: "800", color: colors.text, marginBottom: spacing.md },
  label: { color: colors.textMuted, marginTop: spacing.md, marginBottom: 6, fontWeight: "600" },
  in: {
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.secondaryBg,
    borderRadius: radius.sm, padding: 12, color: colors.text,
  },
  two: { flexDirection: "row", gap: 12 },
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
  nisbatlar: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  nisbat: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm,
    backgroundColor: colors.secondaryBg, alignItems: "center",
  },
  nisbatOn: { backgroundColor: colors.text },
  nisbatText: { fontWeight: "700", color: colors.text, fontSize: 12 },
  nisbatTextOn: { color: "#fff" },
  nisbatKod: { fontSize: 10, color: colors.textMuted },
  muddatlar: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  muddatBtn: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.sm,
    backgroundColor: colors.secondaryBg,
  },
  muddatOn: { backgroundColor: colors.sale },
  muddatText: { fontWeight: "700", color: colors.text, fontSize: 12 },
  muddatBekor: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.sm,
    borderWidth: 1.5, borderColor: colors.line,
  },
  muddatBekorText: { fontWeight: "700", color: colors.textMuted, fontSize: 12 },
  muddatIzoh: { color: colors.textMuted, fontSize: 12, marginTop: 8, lineHeight: 17 },
  rasmOchir: { alignSelf: "center", marginTop: 8, padding: 8 },
  rasmOchirText: { color: colors.sale, fontWeight: "700" },
  rasmTugma: { flexDirection: "row", gap: 10 },
  rasmBtn: {
    flex: 1, alignItems: "center", gap: 6, paddingVertical: 22,
    borderWidth: 1.5, borderColor: colors.brand, borderStyle: "dashed",
    borderRadius: radius.md,
  },
  rasmText: { color: colors.brand, fontWeight: "700" },
  yuklanmoqda: { color: colors.textMuted, textAlign: "center", marginTop: 8 },
  check: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: spacing.lg },
  box: {
    width: 26, height: 26, borderRadius: 7, borderWidth: 1.5, borderColor: colors.brand,
    alignItems: "center", justifyContent: "center",
  },
  boxOn: { backgroundColor: colors.brand },
  checkText: { color: colors.text, fontWeight: "600" },
});
