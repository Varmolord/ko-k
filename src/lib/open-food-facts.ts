import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { factsSchema, readFacts } from "./facts";
import { allowedImage, dbOfRedirect, productDbIds, productDbs, type ProductDb } from "./product-db";
import { serverSlot } from "./rate-limit";
import { allergenSchema, type Allergen } from "./schemas";

/**
 * Open Food Facts a sesterské databáze (licence ODbL, fotky CC BY-SA). Data se nikdy neukládají do naší databáze,
 * žijí jen v odděleném cache Next.js, a rozhraní vždy uvádí zdroj.
 */
const tagToAllergen: Record<string, Allergen> = {
  "en:gluten": "gluten", "en:crustaceans": "crustaceans", "en:eggs": "eggs", "en:fish": "fish", "en:peanuts": "peanuts",
  "en:soybeans": "soy", "en:milk": "milk", "en:nuts": "nuts", "en:celery": "celery", "en:mustard": "mustard",
  "en:sesame-seeds": "sesame", "en:sulphur-dioxide-and-sulphites": "sulphites", "en:lupin": "lupin", "en:molluscs": "molluscs",
};

const text = z.string().nullish().catch(null);
const tags = z.array(z.string()).nullish().catch(null);
const hitSchema = z.object({
  code: z.string().regex(/^\d{4,14}$/),
  product_name: text, product_name_cs: text, quantity: text,
  brands: tags, allergens: tags, traces: tags,
  ingredients_text: text, ingredients_text_cs: text,
  image_front_small_url: text, image_front_url: text, nutriscore_grade: text, compared_to_category: text,
});
const responseSchema = z.object({ hits: z.array(z.unknown()) });

export const photoKinds = ["front", "ingredients", "nutrition", "packaging"] as const;
const photoSchema = z.object({ kind: z.enum(photoKinds), small: z.string(), large: z.string() });
export type ProductPhoto = z.infer<typeof photoSchema>;

export const offProductSchema = z.object({
  db: z.enum(productDbIds),
  code: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  quantity: z.string().nullable(),
  /** null = v databázi chybí. Prázdný údaj nevydáváme za "bez alergenů". */
  allergens: z.array(allergenSchema).nullable(),
  traces: z.array(allergenSchema),
  ingredients: z.string().nullable(),
  image: z.string().nullable(),
  /** Z vyhledávání jen přední strana, z detailu všechny čtyři pohledy. */
  photos: z.array(photoSchema),
  nutriscore: z.enum(["a", "b", "c", "d", "e"]).nullable(),
  category: z.string().nullable(),
  /** Živiny a složení na 100 g. Hledání je nevrací, jen katalog a detail. */
  facts: factsSchema.nullable(),
});
export type OffProduct = z.infer<typeof offProductSchema>;

const CATEGORY = /^[a-z]{2}:[a-z0-9-]{2,70}$/;

const toAllergens = (list: string[] | null | undefined) => (list ?? []).flatMap((t) => tagToAllergen[t] ?? []);

/** Adresy jednoho pohledu podle jazyka, například { cs: "https://…" }. */
const byLanguage = z.record(z.string(), z.string()).optional().catch(undefined);
const selectedSchema = z.object({ display: byLanguage, small: byLanguage, thumb: byLanguage }).optional().catch(undefined);
const pick = (urls: Record<string, string> | undefined): string | null =>
  urls ? [urls.cs, urls.sk, urls.en, ...Object.values(urls)].map(allowedImage).find((u) => u !== null) ?? null : null;

/** Od každého pohledu nejvýš jedna fotka, nejraději česká. */
export function parsePhotos(input: unknown): ProductPhoto[] {
  const all = z.record(z.string(), z.unknown()).safeParse(input).data ?? {};
  return photoKinds.flatMap((kind) => {
    const urls = selectedSchema.parse(all[kind]);
    const large = pick(urls?.display) ?? pick(urls?.small);
    return large ? [{ kind, large, small: pick(urls?.small) ?? pick(urls?.thumb) ?? large }] : [];
  });
}

export function parseHits(json: unknown): OffProduct[] {
  const seen = new Set<string>();
  return responseSchema.parse(json).hits.flatMap((raw) => {
    const hit = hitSchema.safeParse(raw).data;
    const name = (hit?.product_name_cs || hit?.product_name)?.trim();
    if (!hit || !name || seen.has(hit.code)) return [];
    seen.add(hit.code);
    const large = allowedImage(hit.image_front_url);
    const image = allowedImage(hit.image_front_small_url) ?? large;
    return [{
      db: "food" as const,
      code: hit.code,
      name: name.slice(0, 80),
      brand: hit.brands?.map((b) => b.replace(/^\w\w:/, "")).join(", ").slice(0, 60) || null,
      quantity: hit.quantity?.trim().slice(0, 30) || null,
      allergens: hit.allergens?.length ? toAllergens(hit.allergens) : null,
      traces: toAllergens(hit.traces),
      ingredients: (hit.ingredients_text_cs || hit.ingredients_text)?.slice(0, 1500) || null,
      image,
      photos: image ? [{ kind: "front" as const, small: image, large: large ?? image }] : [],
      nutriscore: offProductSchema.shape.nutriscore.catch(null).parse(hit.nutriscore_grade),
      category: hit.compared_to_category && CATEGORY.test(hit.compared_to_category) ? hit.compared_to_category : null,
      facts: readFacts(raw as Record<string, unknown>),
    }];
  });
}

const BASE = process.env.OFF_BASE_URL || "https://search.openfoodfacts.org";

const headers = { "User-Agent": `Kosik/0.4 (${process.env.OPERATOR_EMAIL || "https://github.com/Varmolord/ko-k"})` };

/** Databáze povoluje 15 čtení a 10 hledání za minutu na adresu serveru. Jinak nás zablokuje všechny. */
const slots = { read: 15, search: 10 } as const;
class NotFound extends Error {}

/** Odpověď se drží den a do limitu se počítá jen skutečný dotaz. Chyba se do mezipaměti neuloží. */
const ask = unstable_cache(async (url: string, kind: keyof typeof slots): Promise<{ location: string | null; json: unknown }> => {
  if (!serverSlot(`off-${kind}`, slots[kind])) throw new Error("vyčerpaný limit dotazů");
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(8000), redirect: "manual", cache: "no-store" });
  if (response.status === 404) throw new NotFound();
  if (response.status >= 300 && response.status < 400) return { location: response.headers.get("location") ?? "", json: null };
  if (!response.ok) throw new Error(String(response.status));
  return { location: null, json: await response.json() };
}, ["open-food-facts"], { revalidate: 86_400 });

async function query(search: string, extra: Record<string, string> = {}): Promise<OffProduct[] | null> {
  const params = new URLSearchParams({
    q: `${search} countries:"en:czech-republic"`, langs: "cs,en", page_size: "12",
    fields: Object.keys(hitSchema.shape).join(","), ...extra,
  });
  try {
    const { location, json } = await ask(`${BASE}/search?${params}`, "search");
    if (location !== null) throw new Error("nečekané přesměrování");
    return parseHits(json);
  } catch (error) {
    console.error("Open Food Facts neodpovídá:", error instanceof Error ? error.message : "chyba");
    return null;
  }
}

export async function searchProducts(input: string): Promise<OffProduct[] | null> {
  // Jen písmena a číslice: ostatní znaky mají ve vyhledávači zvláštní význam.
  const words = input.replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\b(AND|OR|NOT)\b/g, " ").trim().slice(0, 60);
  return words.length < 2 ? [] : query(words);
}

/** Nejznámější výrobky ze stejné kategorie. */
export async function similarProducts(category: string): Promise<OffProduct[] | null> {
  return CATEGORY.test(category) ? query(`categories:"${category}"`, { sort_by: "-unique_scans_n", page_size: "24" }) : [];
}

/** Detail podle kódu má jiné názvy polí než vyhledávač. */
const detailSchema = z.object({
  product: z.object({ brands: text, allergens_tags: tags, traces_tags: tags, selected_images: z.unknown().optional(), product_type: z.enum(productDbIds).optional().catch(undefined) }).loose().nullish(),
});

export function parseDetail(json: unknown, code: string, db: ProductDb = "food"): OffProduct | undefined {
  const { product } = detailSchema.parse(json);
  if (!product) return undefined;
  const { brands, allergens_tags, traces_tags, selected_images, product_type, ...rest } = product;
  const [found] = parseHits({ hits: [{ ...rest, code, brands: brands ? brands.split(",").map((b) => b.trim()) : null, allergens: allergens_tags, traces: traces_tags }] });
  if (!found) return undefined;
  const selected = parsePhotos(selected_images);
  // Co chybí ve výběru podle jazyků, bývá v hotových adresách image_*_url.
  const photos = photoKinds.flatMap((kind) => {
    const photo = selected.find((s) => s.kind === kind);
    if (photo) return [photo];
    const small = allowedImage(rest[`image_${kind}_small_url`]);
    const large = allowedImage(rest[`image_${kind}_url`]) ?? small;
    return large ? [{ kind, large, small: small ?? large }] : [];
  });
  return { ...found, db: product_type ?? db, image: found.image ?? photos[0]?.small ?? null, photos };
}

const detailFields = [
  "product_type", "product_name", "product_name_cs", "quantity", "brands", "allergens_tags", "traces_tags", "ingredients_text", "ingredients_text_cs", "selected_images",
  ...photoKinds.flatMap((kind) => [`image_${kind}_url`, `image_${kind}_small_url`]), "nutriscore_grade", "compared_to_category", "nutriments", "nova_group", "additives_tags", "ingredients_n", "labels_tags", "packaging_tags",
].join(",");

/**
 * Hledá ve všech databázích najednou. Když výrobek patří do jiné, přijde přesměrování:
 * cíl skládáme sami a jen na známou doménu. undefined = kód nikde není, null = databáze neodpověděla.
 */
export async function productByCode(code: string, first: ProductDb = "food"): Promise<OffProduct | null | undefined> {
  let db = first;
  try {
    for (let hop = 0; hop < 2; hop++) {
      const { location, json } = await ask(`${process.env.OFF_BASE_URL || `https://world.${productDbs[db].site}`}/api/v3/product/${code}?product_type=all&fields=${detailFields}`, "read");
      if (location === null) return parseDetail(json, code, db);
      const target = dbOfRedirect(location);
      if (!target || target === db) throw new Error("nečekané přesměrování");
      db = target;
    }
    throw new Error("opakované přesměrování");
  } catch (error) {
    if (error instanceof NotFound) return undefined;
    console.error(`${productDbs[db].name} neodpovídá:`, error instanceof Error ? error.message : "chyba");
    return null;
  }
}
