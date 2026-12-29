"use server";

import { z } from "zod";
import { productByCode, searchProducts, type OffProduct } from "@/lib/open-food-facts";
import { pricesFor, type CommunityPrice } from "@/lib/open-prices";
import { productDbIds } from "@/lib/product-db";
import type { FeedOffer } from "@/lib/product-feed";
import { findOffers } from "@/lib/providers/product-feed";
import { withinRate } from "@/lib/rate-limit";
import { catalog } from "@/lib/catalog";
import { believable, sharedPrices } from "@/lib/shared-prices";

/** Všude platí: null = zdroj neodpověděl, prázdné = zdroj odpověděl a nic nemá. */
export type ProductDetails = { product: OffProduct | null; prices: CommunityPrice[] | null; offers: FeedOffer[] | null };

export async function loadDetails(codeInput: unknown, dbInput: unknown): Promise<ProductDetails> {
  const code = z.string().regex(/^\d{4,14}$/).safeParse(codeInput);
  if (!code.success || !(await withinRate("detail", 30))) return { product: null, prices: null, offers: null };
  const [product, open, offers, shared] = await Promise.all([
    productByCode(code.data, z.enum(productDbIds).catch("food").parse(dbInput)), pricesFor(code.data), findOffers(code.data), sharedPrices([code.data]),
  ]);
  const known = catalog()?.byCode(code.data)?.price ?? null;
  // Z účtenek uživatelů i z otevřené databáze, nejnovější první.
  const own = shared.filter((s) => believable(s, known)).map((s): CommunityPrice => ({ price: s.price, date: s.date, store: s.store, city: s.branch, discounted: s.discounted, perKg: false, old: false }));
  const prices = open || own.length ? [...own, ...(open ?? [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8) : null;
  return { product: product ?? null, prices, offers };
}

export type RealResults = { products: OffProduct[] | null; offers: FeedOffer[] | null };

export async function findReal(input: unknown): Promise<RealResults> {
  const query = z.string().trim().min(2).max(120).safeParse(input);
  if (!query.success) return { products: [], offers: [] };
  if (!(await withinRate("real", 20))) return { products: null, offers: null };
  const [products, offers] = await Promise.all([searchProducts(query.data), findOffers(query.data)]);
  return { products, offers };
}
