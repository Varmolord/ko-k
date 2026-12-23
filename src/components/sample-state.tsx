"use client";

import { createContext, use, useMemo, useState, type ReactNode } from "react";
import { sampleCoupons, samplePublicCoupons } from "@/data/samples";
import type { Coupon, PublicCoupon } from "@/lib/schemas";

export type Vote = "worked" | "failed";

type SampleState = {
  today: string;
  coupons: Coupon[];
  setCouponUsed: (id: string, used: boolean) => void;
  publicCoupons: PublicCoupon[];
  votes: Record<string, Vote>;
  vote: (id: string, vote: Vote) => void;
};

const Context = createContext<SampleState | null>(null);

/** Ukázkové slevy a kupóny žijí jen v paměti stránky. Ve Fázi 5 je nahradí databáze. */
export function SampleStateProvider({ today, children }: { today: string; children: ReactNode }) {
  const [coupons, setCoupons] = useState(() => sampleCoupons(today));
  const [publicCoupons] = useState(() => samplePublicCoupons(today));
  const [votes, setVotes] = useState<Record<string, Vote>>({});

  const value = useMemo<SampleState>(
    () => ({
      today,
      coupons,
      setCouponUsed: (id, used) => setCoupons((all) => all.map((c) => (c.id === id ? { ...c, used } : c))),
      publicCoupons,
      votes,
      vote: (id, vote) => setVotes((all) => ({ ...all, [id]: vote })),
    }),
    [today, coupons, publicCoupons, votes],
  );
  return <Context value={value}>{children}</Context>;
}

export function useSampleState(): SampleState {
  const state = use(Context);
  if (!state) throw new Error("useSampleState musí být uvnitř SampleStateProvider");
  return state;
}
