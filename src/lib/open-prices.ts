import "server-only";
import { z } from "zod";
import { addDays, daysBetween, todayInPrague } from "./dates";
import { parseNumber } from "./product-page";

/**
 * Open Prices (licence ODbL): ceny, které lidé opsali z cenovek a účtenek.
 * Nikdy to není aktuální cena obchodu, proto má každá datum a stará i označení.
 */
export type CommunityPrice = {
  price: number;
  /** Cena za kilogram místo za kus. */
  perKg: boolean;
  discounted: boolean;
  /** RRRR-MM-DD */
  date: string;
  store: string | null;
  city: string | null;
  old: boolean;
};

const OLD_AFTER_DAYS = 60;
const HIDDEN_AFTER_DAYS = 365;
const SHOWN = 5;

/** Bez řídicích znaků a znaků, které obracejí směr textu. */
const line = (max: number) =>
  z.string().transform((s) => s.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max) || null).nullish().catch(null);
const priceSchema = z.object({
  product_code: z.string(),
  price: z.union([z.number(), z.string()]).transform(parseNumber).pipe(z.number().positive().max(100_000)),
  currency: z.literal("CZK"),
  date: z.iso.date(),
  price_per: z.string().nullish().catch(null),
  price_is_discounted: z.boolean().nullish().catch(null),
  duplicate_of: z.unknown().optional(),
  location: z.object({ osm_name: line(60), osm_address_city: line(60), website_url: z.string().nullish().catch(null) }).nullish().catch(null),
});
const sameCode = (a: string, b: string) => a.replace(/^0+/, "") === b.replace(/^0+/, "");

export function parsePrices(json: unknown, code: string, today: string): CommunityPrice[] {
  const seen = new Set<string>();
  return z.object({ items: z.array(z.unknown()) }).parse(json).items.flatMap((raw) => {
    const row = priceSchema.safeParse(raw).data;
    if (!row || row.duplicate_of || !sameCode(row.product_code, code)) return [];
    const age = daysBetween(row.date, today);
    if (age < 0 || age > HIDDEN_AFTER_DAYS) return [];
    const web = row.location?.website_url;
    const store = row.location?.osm_name ?? (web && URL.canParse(web) ? new URL(web).hostname.replace(/^www\./, "") || null : null);
    const price: CommunityPrice = {
      price: row.price, perKg: row.price_per === "KILOGRAM", discounted: row.price_is_discounted === true,
      date: row.date, store, city: row.location?.osm_address_city ?? null, old: age > OLD_AFTER_DAYS,
    };
    const key = JSON.stringify(price);
    if (seen.has(key)) return [];
    seen.add(key);
    return [price];
  }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, SHOWN);
}

/** null = databáze neodpověděla, prázdné pole = cenu nikdo nezapsal. */
export async function pricesFor(code: string): Promise<CommunityPrice[] | null> {
  const today = todayInPrague();
  const params = new URLSearchParams({ product_code: code, currency: "CZK", date__gte: addDays(today, -HIDDEN_AFTER_DAYS), order_by: "-date", size: "20" });
  try {
    const response = await fetch(`${process.env.OFF_BASE_URL || "https://prices.openfoodfacts.org"}/api/v1/prices?${params}`, {
      headers: { "User-Agent": `Kosik/0.4 (${process.env.OPERATOR_EMAIL || "https://github.com/Varmolord/ko-k"})` },
      signal: AbortSignal.timeout(6000), redirect: "error", next: { revalidate: 21_600 },
    });
    if (!response.ok) throw new Error(String(response.status));
    return parsePrices(await response.json(), code, today);
  } catch (error) {
    console.error("Open Prices neodpovídá:", error instanceof Error ? error.message : "chyba");
    return null;
  }
}
