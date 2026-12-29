import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { daysBetween, todayInPrague } from "./dates";
import type { OffProduct } from "./open-food-facts";
import { allergenSchema, categorySchema, type Category } from "./schemas";
import { matchScore, wordsOf } from "./word-match";

/**
 * Katalog výrobků prodávaných v Česku z Open Food Facts (ODbL), viz data/README.md.
 * Hledá se v paměti serveru, takže našeptávání nezatěžuje cizí databázi ani nečeká na síť.
 */
const row = z.tuple([
  z.string(), z.string(), z.string().nullable(), z.string().nullable(),
  /** Fotka jako "jazyk.revize". */
  z.string().nullable(), z.number().int().nullable(), z.array(z.number().int()).nullable(), z.array(z.number().int()), z.enum(["a", "b", "c", "d", "e"]).nullable(),
]);
const fileSchema = z.object({ date: z.iso.date(), allergens: z.array(allergenSchema), kinds: z.array(z.tuple([categorySchema, z.string()])), products: z.array(row),
  /** Poslední cena opsaná z obchodu: částka, datum, obchod, za kilogram, ve slevě. */
  prices: z.record(z.string(), z.tuple([z.number().positive(), z.iso.date(), z.string().nullable(), z.boolean(), z.boolean()])).default({}),
});
type Row = z.infer<typeof row>;

export type CatalogPrice = { price: number; date: string; store: string | null; perKg: boolean; discounted: boolean };
/** Cena sdílená z účtenek uživatelů. `reports`: kolik lidí ji potvrdilo. */
export type SharedPrice = { code: string; price: number; store: string; branch: string | null; date: string; discounted: boolean; reports: number };
export type CatalogProduct = OffProduct & { department: Category | null; price: CatalogPrice | null };
/** Starší cena už nic neříká. */
const PRICE_DAYS = 180;
export type CatalogKind = { id: number; category: Category; name: string; count: number };

const codePath = (code: string) => {
  const full = code.padStart(13, "0");
  return `${full.slice(0, 3)}/${full.slice(3, 6)}/${full.slice(6, 9)}/${full.slice(9)}`;
};
const photo = (code: string, token: string, size: 200 | 400) => `https://images.openfoodfacts.org/images/products/${codePath(code)}/front_${token}.${size}.jpg`;

const SIZE = /(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l)(?![\p{L}\p{N}])/iu;
/** "0,5 l" i "500 ml" je totéž. */
function sizeOf(text: string): string | null {
  const [, amount, unit] = SIZE.exec(text) ?? [];
  if (!amount || !unit) return null;
  const n = Number(amount.replace(",", "."));
  const u = unit.toLowerCase();
  return u === "kg" ? `${n * 1000} g` : u === "l" ? `${n * 1000} ml` : u === "cl" ? `${n * 10} ml` : `${n} ${u}`;
}

export function createCatalog(input: unknown) {
  const { allergens, kinds, products, prices } = fileSchema.parse(input);
  const named = (ids: number[]) => ids.flatMap((i) => allergens[i] ?? []);
  const priceOf = (code: string): CatalogPrice | null => {
    const [price, date, store, perKg, discounted] = prices[code] ?? [];
    return price && date && daysBetween(date, todayInPrague()) <= PRICE_DAYS ? { price, date, store: store ?? null, perKg: perKg === true, discounted: discounted === true } : null;
  };
  const toProduct = ([code, name, brand, quantity, image, kind, contains, traces, nutriscore]: Row): CatalogProduct => ({
    db: "food", code, name, brand, quantity, nutriscore, ingredients: null, category: null, department: kind === null ? null : (kinds[kind]?.[0] ?? null),
    price: priceOf(code),
    allergens: contains && named(contains), traces: named(traces),
    image: image && photo(code, image, 200),
    photos: image ? [{ kind: "front", small: photo(code, image, 200), large: photo(code, image, 400) }] : [],
  });
  const index = products.map((p) => ({ p, name: wordsOf(p[1]), brand: wordsOf(p[2] ?? ""), kind: p[5] === null ? [] : wordsOf(kinds[p[5]]?.[1] ?? "") }));
  const byCode = new Map(products.map((p) => [p[0].replace(/^0+/, ""), p]));

  return {
    /** Soubor je seřazený podle oblíbenosti, stejně dobré shody ji proto drží. */
    search(query: string, limit: number, offset = 0): CatalogProduct[] {
      const q = wordsOf(query).slice(0, 8);
      return index.flatMap(({ p, name, brand, kind }, i) => {
        // Slovo se počítá, ať je v názvu, ve značce, nebo podle druhu ("máslo" najde i "Jihočeské" od Madety).
        const score = Math.max(matchScore(q, name), matchScore(q, [...name, ...brand, ...kind]) * 0.7, matchScore(q, [...brand, ...name]) * 0.9);
        const sameKind = q.some((w) => kind.includes(w)) ? 6 : q.some((w) => w.length > 2 && kind.some((k) => k.startsWith(w))) ? 3 : 0;
        return score ? [{ p, score: score + sameKind - i / products.length * 6 }] : [];
      }).sort((a, b) => b.score - a.score).slice(offset, offset + limit).map((f) => toProduct(f.p));
    },
    browse: (category: Category, kind: number | null, limit: number, offset = 0): CatalogProduct[] =>
      products.filter((p) => p[5] !== null && (kind === null ? kinds[p[5]]?.[0] === category : p[5] === kind)).slice(offset, offset + limit).map(toProduct),
    kinds: (): CatalogKind[] => kinds.map(([category, name], id) => ({ id, category, name, count: products.filter((p) => p[5] === id).length })),
    /** Výrobky, které můžou být řádkem z účtenky. `sure`: sedí všechna slova i velikost, dá se předvybrat. */
    forReceipt(name: string, store: string | null, limit = 4): { products: CatalogProduct[]; sure: boolean } {
      const size = sizeOf(name);
      const q = wordsOf(name.replace(SIZE, " ")).filter((w) => w.length > 2 && !/^\d+$/.test(w));
      if (!q.length) return { products: [], sure: false };
      const weight = q.reduce((sum, w) => sum + w.length, 0);
      const found = index.flatMap(({ p, name: title, brand, kind }, i) => {
        const words = [...title, ...brand];
        const hit = q.filter((w) => matchScore([w], words) > 0);
        const share = hit.reduce((sum, w) => sum + w.length, 0) / weight;
        // Aspoň jedno slovo musí být z názvu nebo druhu, jen značka nestačí.
        if (share < 0.55 || !hit.some((w) => matchScore([w], [...title, ...kind]) > 0)) return [];
        const own = sizeOf(p[3] ?? "");
        const same = size && own ? size === own : null;
        const extra = title.filter((w) => w.length > 2 && !q.some((x) => matchScore([x], [w]) > 0)).length;
        const label = store !== null && matchScore(wordsOf(store), brand) > 0;
        return [{ p, sure: share === 1 && same === true && extra === 0 && hit.length >= 2, score: share * 10 + (same === true ? 3 : same === false ? -3 : 0) - extra + (label ? 1 : 0) - i / products.length }];
      }).sort((a, b) => b.score - a.score);
      return { products: found.slice(0, limit).map((f) => toProduct(f.p)), sure: found[0]?.sure === true && found[1]?.sure !== true };
    },
    /**
     * Pestrý výběr do regálu: z každého druhu střídavě jeden, jen oblíbené a s fotkou. Podle `seed` je každý den jiný.
     */
    shelf(names: readonly string[], seed: string, limit: number): CatalogProduct[] {
      const mix = (text: string) => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16_777_619) >>> 0, 2_166_136_261);
      const rows = names.map((name) => products.filter((p) => p[4] !== null && p[5] !== null && kinds[p[5]]?.[1] === name).slice(0, 40)
        .sort((a, b) => mix(seed + a[0]) - mix(seed + b[0])));
      const taken = Array.from({ length: limit }, (_, round) => rows.flatMap((row) => (row[round] ? [row[round]] : []))).flat();
      return taken.slice(0, limit).map(toProduct);
    },
    byCode(code: string): CatalogProduct | null {
      const found = byCode.get(code.replace(/^0+/, ""));
      return found ? toProduct(found) : null;
    },
    size: products.length,
  };
}

let loaded: ReturnType<typeof createCatalog> | null = null;
/** null = soubor v nasazení chybí nebo je vadný. Aplikace pak hledá jen v obecném zboží a v živé databázi. */
export function catalog(): ReturnType<typeof createCatalog> | null {
  try {
    return (loaded ??= createCatalog(JSON.parse(readFileSync(path.join(process.cwd(), "data/katalog.json"), "utf8"))));
  } catch (error) {
    console.error("Katalog produktů nejde načíst:", error instanceof Error ? error.message.slice(0, 200) : "chyba");
    return null;
  }
}
