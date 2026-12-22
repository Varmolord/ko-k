"use client";

import { createContext, use, useMemo, useState, type ReactNode } from "react";
import { sampleCoupons, sampleListItems, samplePublicCoupons } from "@/data/samples";
import type { Coupon, ListItem, PublicCoupon } from "@/lib/schemas";

export type Vote = "worked" | "failed";

type SampleState = {
  today: string;
  items: ListItem[];
  addItem: (item: Omit<ListItem, "id" | "done">) => void;
  updateItem: (id: string, patch: Partial<Pick<ListItem, "quantity" | "done">>) => void;
  removeItem: (id: string) => void;
  clearDone: () => void;
  coupons: Coupon[];
  setCouponUsed: (id: string, used: boolean) => void;
  publicCoupons: PublicCoupon[];
  votes: Record<string, Vote>;
  vote: (id: string, vote: Vote) => void;
};

const Context = createContext<SampleState | null>(null);

/** Stav ukázky žije jen v paměti prohlížeče. Od Fáze 2 ho nahradí Supabase. */
export function SampleStateProvider({ today, children }: { today: string; children: ReactNode }) {
  const [items, setItems] = useState(sampleListItems);
  const [nextId, setNextId] = useState(1);
  const [coupons, setCoupons] = useState(() => sampleCoupons(today));
  const [publicCoupons] = useState(() => samplePublicCoupons(today));
  const [votes, setVotes] = useState<Record<string, Vote>>({});

  const value = useMemo<SampleState>(
    () => ({
      today,
      items,
      addItem: (item) => {
        setItems((all) => [...all, { ...item, id: `new-${nextId}`, done: false }]);
        setNextId(nextId + 1);
      },
      updateItem: (id, patch) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i))),
      removeItem: (id) => setItems((all) => all.filter((i) => i.id !== id)),
      clearDone: () => setItems((all) => all.filter((i) => !i.done)),
      coupons,
      setCouponUsed: (id, used) => setCoupons((all) => all.map((c) => (c.id === id ? { ...c, used } : c))),
      publicCoupons,
      votes,
      vote: (id, vote) => setVotes((all) => ({ ...all, [id]: vote })),
    }),
    [today, items, nextId, coupons, publicCoupons, votes],
  );
  return <Context value={value}>{children}</Context>;
}

export function useSampleState(): SampleState {
  const state = use(Context);
  if (!state) throw new Error("useSampleState musí být uvnitř SampleStateProvider");
  return state;
}
