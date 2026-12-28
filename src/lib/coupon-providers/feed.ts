import { z } from "zod";
import { couponSchema } from "../schemas";
import type { CouponProvider, ProvidedCoupon } from "./types";

/** Tvar jednoho kupónu ve feedu, popsaný v docs/kupony.md. Co chybí, zůstane neuvedené. */
const feedCoupon = couponSchema.omit({ code: true, validUntil: true, minPurchase: true, conditions: true, category: true, url: true }).extend({
  code: couponSchema.shape.code.default(null),
  validUntil: couponSchema.shape.validUntil.default(null),
  minPurchase: couponSchema.shape.minPurchase.default(null),
  conditions: couponSchema.shape.conditions.default(null),
  category: couponSchema.shape.category.default(null),
  url: z.url({ protocol: /^https$/ }).max(2000).nullable().default(null),
  verifiedAt: z.iso.date().nullable().default(null),
  /** Partnerský feed: bez výslovného false odkaz označíme jako partnerský. */
  affiliate: z.boolean().default(true),
});

/** Neplatné řádky přeskočí, zbytek feedu tím neutrpí. */
export function parseFeed(input: unknown): ProvidedCoupon[] {
  const rows = z.object({ coupons: z.array(z.unknown()).max(5000) }).safeParse(input);
  if (!rows.success) return [];
  return rows.data.coupons.flatMap((row) => {
    const coupon = feedCoupon.safeParse(row);
    return coupon.success ? [{ ...coupon.data, id: coupon.data.id.slice(0, 100), worked: 0, failed: 0 }] : [];
  });
}

export function feedProvider(url: string, name: string): CouponProvider {
  return {
    id: "feed",
    name,
    sample: false,
    async load() {
      try {
        const response = await fetch(url, { headers: { Accept: "application/json" }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) });
        return response.ok ? parseFeed(await response.json()) : null;
      } catch {
        return null;
      }
    },
  };
}
