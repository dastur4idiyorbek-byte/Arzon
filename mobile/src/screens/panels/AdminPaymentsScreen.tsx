/** Mening to'lov usullarim (karta/telefon/QR rasm). Backend: PATCH /api/admin/stores/{id} { tolov_usullari: [...] }. */
import React, { useEffect, useState } from "react";
import { Alert } from "react-native";
import { api, xatoMatni } from "../../api";
import { colors } from "../../theme";
import { TolovUsuli } from "../../types";
import { Screen, Loader } from "./PanelUI";
import { PaymentMethodsEditor } from "./PaymentMethodsEditor";
import { useAdminStore } from "./useStore";

export default function AdminPaymentsScreen({ route }: any) {
  const storeId: number = route.params.storeId;
  const { store, loading } = useAdminStore(storeId);
  const [items, setItems] = useState<TolovUsuli[]>([]);
  useEffect(() => { if (store) setItems(store.tolov_usullari || []); }, [store]);

  async function saqla(next: TolovUsuli[]): Promise<boolean> {
    const r = await api(`/api/admin/stores/${storeId}`, { method: "PATCH", body: { tolov_usullari: next } });
    if (r.ok) { setItems(next); return true; }
    Alert.alert("Saqlanmadi", xatoMatni(r.status, r.data));
    return false;
  }

  if (loading) return <Loader />;
  return (
    <Screen style={{ backgroundColor: colors.bgSoft }}>
      <PaymentMethodsEditor items={items}
        onCreate={(u) => saqla([...items, u])}
        onUpdate={(u, i) => saqla(items.map((x, k) => (k === i ? u : x)))}
        onDelete={(_, i) => saqla(items.filter((_x, k) => k !== i))} />
    </Screen>
  );
}
