/** GPS: joylashuvni olish va manzilga aylantirish (`/api/reverse-geocode`, bo'lmasa qurilma geokoderi). */
import * as Location from "expo-location";
import { api } from "./api";

export type Joy = { lat: number; lng: number; manzil: string | null };

export async function joriyJoy(): Promise<Joy | null> {
  const p = await Location.requestForegroundPermissionsAsync();
  if (!p.granted) return null;
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const lat = pos.coords.latitude, lng = pos.coords.longitude;
  let manzil: string | null = null;
  const r = await api<any>(`/api/reverse-geocode?lat=${lat}&lng=${lng}`);
  if (r.ok && r.data) manzil = r.data.manzil || r.data.address || r.data.display_name || null;
  if (!manzil) {
    try {
      const g = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      const a = g[0];
      if (a) manzil = [a.street, a.streetNumber, a.district, a.city].filter(Boolean).join(", ") || null;
    } catch { /* manzil qo'lda kiritiladi */ }
  }
  return { lat, lng, manzil };
}
