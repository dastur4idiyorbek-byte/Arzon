import { Linking, Alert } from "react-native";

export const googleMapsUrl = (lat?: number | null, lng?: number | null, manzil?: string | null) =>
  lat != null && lng != null
    ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
    : manzil ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(manzil)}` : null;

export const yandexMapsUrl = (lat?: number | null, lng?: number | null, manzil?: string | null) =>
  lat != null && lng != null
    ? `https://yandex.com/maps/?pt=${lng},${lat}&z=17&l=map`
    : manzil ? `https://yandex.com/maps/?text=${encodeURIComponent(manzil)}` : null;

export async function openUrl(url?: string | null) {
  if (!url) return;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert("Ochilmadi", url);
  }
}

export const callPhone = (tel?: string | null) => tel && openUrl(`tel:${tel.replace(/\s+/g, "")}`);
