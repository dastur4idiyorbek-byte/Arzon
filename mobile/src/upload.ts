/** Rasm tanlash va backendga yuklash (`POST /api/media/upload`, maydon: `rasm`). */
import { Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { API_URL, authHeader } from "./api";

export type Picked = ImagePicker.ImagePickerAsset;

export async function pickImage(kamera = false, kvadrat = false): Promise<Picked | null> {
  const ruxsat = kamera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!ruxsat.granted) {
    Alert.alert("Ruxsat kerak", kamera ? "Kameraga ruxsat bering." : "Galereyaga ruxsat bering.");
    return null;
  }
  const opts: ImagePicker.ImagePickerOptions = {
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    quality: 0.7,
    ...(kvadrat ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : {}),
  };
  const r = kamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  return !r.canceled && r.assets?.[0] ? r.assets[0] : null;
}

function filePart(a: Picked, name: string) {
  return { uri: a.uri, name: a.fileName || name, type: a.mimeType || "image/jpeg" } as any;
}

/** Rasmni yuklab, `/media/db/{id}` manzilini qaytaradi (xato bo'lsa null). */
export async function uploadImage(a: Picked, maxfiy = false): Promise<string | null> {
  const fd = new FormData();
  fd.append("rasm", filePart(a, "rasm.jpg"));
  try {
    const res = await fetch(`${API_URL}/api/media/upload?maxfiy=${maxfiy ? "true" : "false"}`, {
      method: "POST", headers: { ...authHeader() }, body: fd,
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.url) return data.url as string;
    Alert.alert("Rasm yuklanmadi", data?.detail || `Xato kodi: ${res.status}`);
  } catch {
    Alert.alert("Rasm yuklanmadi", "Serverga ulanib bo'lmadi.");
  }
  return null;
}

/** Chekni to'g'ridan-to'g'ri buyurtma/ariza endpointiga yuboradi (maydon: `chek`). */
export async function uploadChek(path: string, a: Picked): Promise<{ ok: boolean; data: any; status: number }> {
  const fd = new FormData();
  fd.append("chek", filePart(a, "chek.jpg"));
  try {
    const res = await fetch(`${API_URL}${path}`, { method: "POST", headers: { ...authHeader() }, body: fd });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, data, status: res.status };
  } catch {
    return { ok: false, data: null, status: 0 };
  }
}
