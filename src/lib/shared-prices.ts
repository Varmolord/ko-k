import "server-only";
import { z } from "zod";
import type { Session } from "./account";
import { catalog, type CatalogProduct, type SharedPrice } from "./catalog";
import { addDays, todayInPrague } from "./dates";
import { check } from "./list-server";
import { shareableBranch } from "./receipt";
import { chains } from "./stores";
import { supabaseConfig } from "./supabase/config";

const rowSchema = z.object({
  code: z.string(), price: z.coerce.number().positive(), store: z.string().max(60), branch: z.string().max(60).nullable(),
  bought_on: z.iso.date(), discounted: z.boolean(), reports: z.number().int().min(1),
});

/** Ceny z účtenek ostatních. Bez cookies, odpověď je pro všechny stejná. Při potížích prostě žádné nejsou. */
export async function sharedPrices(codes: string[]): Promise<SharedPrice[]> {
  if (!supabaseConfig || !codes.length) return [];
  try {
    const response = await fetch(`${supabaseConfig.url}/rest/v1/rpc/community_prices`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(2000),
      headers: { "Content-Type": "application/json", apikey: supabaseConfig.key }, body: JSON.stringify({ codes: codes.slice(0, 60) }),
    });
    // Před spuštěním migrace funkce v databázi není.
    if (!response.ok) {
      await response.body?.cancel();
      return [];
    }
    return z.array(rowSchema).parse(await response.json()).map(({ bought_on: date, ...row }) => ({ ...row, date }));
  } catch {
    return [];
  }
}

/** Cena jediného člověka, která je úplně mimo tu z otevřené databáze, je nejspíš překlep. */
export const believable = (price: SharedPrice, known: CatalogProduct["price"]) =>
  price.reports > 1 || !known || known.perKg || (price.price <= known.price * 2.5 && price.price >= known.price * 0.4);

/** Doplní k výrobkům čerstvější cenu z účtenek. */
export async function withSharedPrices(products: CatalogProduct[]): Promise<CatalogProduct[]> {
  const shared = await sharedPrices(products.map((p) => p.code));
  if (!shared.length) return products;
  return products.map((p) => {
    const [best] = shared.filter((s) => s.code === p.code && believable(s, p.price)).sort((a, b) => b.date.localeCompare(a.date) || a.price - b.price);
    return best && (!p.price || best.date >= p.price.date) ? { ...p, price: { price: best.price, date: best.date, store: best.store, perKg: false, discounted: best.discounted } } : p;
  });
}

const MAX_AGE = 60;
export const shareSchema = z.object({
  purchase: z.uuid(), store: z.string().max(60), branch: z.string().max(60).nullable(), date: z.iso.date(),
  items: z.array(z.object({ code: z.string().regex(/^\d{8,14}$/), price: z.number().positive().max(20_000), discounted: z.boolean() })).min(1).max(100),
});

/** Zapíše ceny z jednoho nákupu a vrátí, kolik jich je. Souhlas hlídá i databáze. */
export async function savePrices({ supabase, userId }: Pick<Session, "supabase" | "userId">, input: z.infer<typeof shareSchema>): Promise<number> {
  const { purchase, store, branch, date, items } = input;
  const today = todayInPrague();
  if (!chains.includes(store) || date > today || date < addDays(today, -MAX_AGE)) return 0;
  const known = catalog();
  const rows = [...new Map(items.filter((i) => known?.byCode(i.code)).map((i) => [i.code, i])).values()].map((i) => ({
    user_id: userId, purchase_id: purchase, code: i.code, price: Math.round(i.price * 100) / 100, store, branch: shareableBranch(branch), bought_on: date, discounted: i.discounted,
  }));
  check(await supabase.from("shared_prices").delete().eq("user_id", userId).eq("purchase_id", purchase));
  if (rows.length) check(await supabase.from("shared_prices").upsert(rows, { onConflict: "user_id,code,store,bought_on", ignoreDuplicates: true }));
  return rows.length;
}
