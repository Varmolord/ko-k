import "server-only";
import { z } from "zod";
import { couponStatus } from "../coupons";
import { todayInPrague } from "../dates";
import type { PublicCoupon } from "../schemas";
import { getSession, createClient } from "../supabase/server";
import { feedProvider } from "./feed";
import { sampleCouponProvider } from "./sample";
import type { CouponProvider } from "./types";

/** Aktivní zdroje. S připojeným feedem ukázka zmizí, aby se nemíchala se skutečnými kupóny. */
function providers(): CouponProvider[] {
  const url = process.env.COUPON_FEED_URL?.trim();
  return url?.startsWith("https://") ? [feedProvider(url, process.env.COUPON_FEED_NAME?.trim() || new URL(url).hostname)] : [sampleCouponProvider];
}

export type Vote = "worked" | "failed";
export type PublicCoupons = { coupons: PublicCoupon[]; votes: Record<string, Vote>; canVote: boolean; failed: boolean };

const countsSchema = z.record(z.string(), z.object({ worked: z.number().int(), failed: z.number().int() }));

export async function loadPublicCoupons(): Promise<PublicCoupons> {
  const today = todayInPrague();
  const loaded = await Promise.all(providers().map(async (p) => ({ p, rows: await p.load(today) })));
  let coupons = loaded.flatMap(({ p, rows }) =>
    (rows ?? []).filter((c) => couponStatus({ ...c, used: false }, today) !== "expired")
      .map((c): PublicCoupon => ({ ...c, id: `${p.id}:${c.id}`, source: { id: p.id, name: p.name, sample: p.sample } })),
  );
  const result: PublicCoupons = { coupons, votes: {}, canVote: false, failed: loaded.some((l) => l.rows === null) };
  const supabase = await createClient();
  if (!supabase || coupons.length === 0) return result;

  const counts: Record<string, { worked: number; failed: number }> = {};
  for (let i = 0; i < coupons.length; i += 200) {
    const { data, error } = await supabase.rpc("coupon_vote_counts", { ids: coupons.slice(i, i + 200).map((c) => c.id) });
    if (error) return result;
    Object.assign(counts, countsSchema.catch({}).parse(data));
  }
  coupons = coupons.map((c) => ({ ...c, worked: c.worked + (counts[c.id]?.worked ?? 0), failed: c.failed + (counts[c.id]?.failed ?? 0) }));
  const session = await getSession();
  if (!session) return { ...result, coupons };
  const own = await session.supabase.from("coupon_votes").select("coupon_id, worked").eq("user_id", session.userId);
  return {
    ...result, coupons, canVote: !own.error,
    votes: Object.fromEntries((own.data ?? []).map((v) => [v.coupon_id, v.worked ? "worked" : "failed"])),
  };
}
