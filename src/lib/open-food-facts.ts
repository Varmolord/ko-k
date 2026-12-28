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
  image_front_small_url: text,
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
});
export type OffProduct = z.infer<typeof offProductSchema>;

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
    }];
  });
}

const BASE = process.env.OFF_BASE_URL || "https://search.openfoodfacts.org";

export async function searchProducts(query: string): Promise<OffProduct[] | null> {
  // Jen písmena a číslice: ostatní znaky mají ve vyhledávači zvláštní význam.
  const words = query.replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\b(AND|OR|NOT)\b/g, " ").trim().slice(0, 60);
  if (words.length < 2) return [];
  const params = new URLSearchParams({
    q: `${words} countries:"en:czech-republic"`, langs: "cs,en", page_size: "12",
    fields: Object.keys(hitSchema.shape).join(","),
  });
  try {
    const response = await fetch(`${BASE}/search?${params}`, {
      headers: { "User-Agent": `Kosik/0.3 (${process.env.OPERATOR_EMAIL || "https://github.com/Varmolord/ko-k"})` },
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
