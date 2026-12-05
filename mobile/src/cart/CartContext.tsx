import React, { createContext, useContext, useMemo, useState } from "react";
import { CartLine, Product, qatorNarxi } from "../types";

type CartState = {
  lines: CartLine[];
  count: number;
  subtotal: number;
  add: (p: Product, olcham?: string | null, rang?: string | null, variant?: string | null, soni?: number) => void;
  changeQty: (key: string, d: number) => void;
  clear: () => void;
  removeStore: (storeId: number) => void;
  keyOf: (l: CartLine) => string;
};

const Ctx = createContext<CartState>({} as CartState);
export const useCart = () => useContext(Ctx);

const key = (p: Product, olcham?: string | null, rang?: string | null, variant?: string | null) =>
  `${p.id}|${olcham || ""}|${rang || ""}|${variant || ""}`;
/** Bir bosishda qancha qo'shiladi: mahsulot qadami (masalan 10 ml), bo'lmasa 1. */
const qadamOf = (p: Product) => Math.max(1, p.qadam || 1);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);

  function add(p: Product, olcham?: string | null, rang?: string | null, variant?: string | null, soni?: number) {
    const q = qadamOf(p);
    const nechta = Math.max(q, soni || q);
    setLines((prev) => {
      const k = key(p, olcham, rang, variant);
      const i = prev.findIndex((l) => key(l.product, l.olcham, l.rang, l.variant) === k);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], soni: next[i].soni + nechta };
        return next;
      }
      return [...prev, { product: p, soni: nechta, olcham, rang, variant }];
    });
  }

  function changeQty(k: string, d: number) {
    setLines((prev) =>
      prev
        .map((l) => {
          if (key(l.product, l.olcham, l.rang, l.variant) !== k) return l;
          const q = qadamOf(l.product);
          const soni = l.soni + d * q;
          return { ...l, soni: soni < q ? 0 : soni };  // qadamdan kam bo'lsa — savatdan chiqadi
        })
        .filter((l) => l.soni > 0)
    );
  }

  const { count, subtotal } = useMemo(() => {
    let c = 0, s = 0;
    for (const l of lines) {
      c += l.soni;
      s += qatorNarxi(l) * l.soni;
    }
    return { count: c, subtotal: s };
  }, [lines]);

  return (
    <Ctx.Provider
      value={{ lines, count, subtotal, add, changeQty, clear: () => setLines([]),
               removeStore: (id) => setLines((prev) => prev.filter((l) => l.product.store_id !== id)),
               keyOf: (l) => key(l.product, l.olcham, l.rang, l.variant) }}
    >
      {children}
    </Ctx.Provider>
  );
}
