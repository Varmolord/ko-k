import "server-only";
import { z } from "zod";
import { allergenSchema, type Allergen } from "./schemas";

/**
 * Open Food Facts (licence ODbL). Data se nikdy neukládají do naší databáze,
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
  image_front_small_url: text, nutriscore_grade: text, compared_to_category: text,
});
const responseSchema = z.object({ hits: z.array(z.unknown()) });

export const offProductSchema = z.object({
  code: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  quantity: z.string().nullable(),
  /** null = v databázi chybí. Prázdný údaj nevydáváme za "bez alergenů". */
  allergens: z.array(allergenSchema).nullable(),
  traces: z.array(allergenSchema),
  ingredients: z.string().nullable(),
  image: z.string().nullable(),
  nutriscore: z.enum(["a", "b", "c", "d", "e"]).nullable(),
  category: z.string().nullable(),
});
export type OffProduct = z.infer<typeof offProductSchema>;

const CATEGORY = /^[a-z]{2}:[a-z0-9-]{2,70}$/;

const toAllergens = (list: string[] | null | undefined) => (list ?? []).flatMap((t) => tagToAllergen[t] ?? []);

export function parseHits(json: unknown): OffProduct[] {
  const seen = new Set<string>();
  return responseSchema.parse(json).hits.flatMap((raw) => {
    const hit = hitSchema.safeParse(raw).data;
    const name = (hit?.product_name_cs || hit?.product_name)?.trim();
    if (!hit || !name || seen.has(hit.code)) return [];
    seen.add(hit.code);
    const image = hit.image_front_small_url;
    return [{
      code: hit.code,
      name: name.slice(0, 80),
      brand: hit.brands?.map((b) => b.replace(/^\w\w:/, "")).join(", ").slice(0, 60) || null,
      quantity: hit.quantity?.trim().slice(0, 30) || null,
      allergens: hit.allergens?.length ? toAllergens(hit.allergens) : null,
      traces: toAllergens(hit.traces),
      ingredients: (hit.ingredients_text_cs || hit.ingredients_text)?.slice(0, 1500) || null,
      image: image?.startsWith("https://images.openfoodfacts.org/") ? image : null,
      nutriscore: offProductSchema.shape.nutriscore.catch(null).parse(hit.nutriscore_grade),
      category: hit.compared_to_category && CATEGORY.test(hit.compared_to_category) ? hit.compared_to_category : null,
    }];
  });
}

const BASE = process.env.OFF_BASE_URL || "https://search.openfoodfacts.org";

const headers = { "User-Agent": `Kosik/0.4 (${process.env.OPERATOR_EMAIL || "https://github.com/Varmolord/ko-k"})` };

async function query(search: string, extra: Record<string, string> = {}): Promise<OffProduct[] | null> {
  const params = new URLSearchParams({
    q: `${search} countries:"en:czech-republic"`, langs: "cs,en", page_size: "12",
    fields: Object.keys(hitSchema.shape).join(","), ...extra,
  });
  try {
    const response = await fetch(`${BASE}/search?${params}`, {
      headers,
      signal: AbortSignal.timeout(8000),
      redirect: "error",
      next: { revalidate: 86_400 },
    });
    if (!response.ok) throw new Error(String(response.status));
    return parseHits(await response.json());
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
  product: z.object({ brands: text, allergens_tags: tags, traces_tags: tags }).loose().nullish(),
});

export function parseDetail(json: unknown, code: string): OffProduct | undefined {
  const { product } = detailSchema.parse(json);
  if (!product) return undefined;
  const { brands, allergens_tags, traces_tags, ...rest } = product;
  return parseHits({ hits: [{ ...rest, code, brands: brands ? brands.split(",").map((b) => b.trim()) : null, allergens: allergens_tags, traces: traces_tags }] })[0];
}

/** undefined = databáze kód nezná, null = neodpověděla. */
export async function productByCode(code: string): Promise<OffProduct | null | undefined> {
  const fields = "product_name,product_name_cs,quantity,brands,allergens_tags,traces_tags,ingredients_text,ingredients_text_cs,image_front_small_url,nutriscore_grade,compared_to_category";
  try {
    const response = await fetch(`${process.env.OFF_BASE_URL || "https://world.openfoodfacts.org"}/api/v2/product/${code}.json?fields=${fields}`, {
      headers, signal: AbortSignal.timeout(8000), redirect: "error", next: { revalidate: 86_400 },
    });
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(String(response.status));
    return parseDetail(await response.json(), code);
  } catch (error) {
    console.error("Open Food Facts neodpovídá:", error instanceof Error ? error.message : "chyba");
    return null;
  }
}
