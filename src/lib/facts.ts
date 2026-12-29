import { z } from "zod";

/** Složení a živiny potraviny na 100 g nebo 100 ml. null = databáze údaj nemá, nikdy odhad. */
const per100 = z.number().min(0).max(905).nullable();
export const nutrientKeys = ["kcal", "protein", "carbs", "sugars", "fat", "saturated", "fiber", "salt"] as const;
export type Nutrient = (typeof nutrientKeys)[number];
export const packagings = ["plastic", "glass", "paper", "metal"] as const;

export const factsSchema = z.object({
  ...(Object.fromEntries(nutrientKeys.map((k) => [k, per100])) as Record<Nutrient, typeof per100>),
  /** Stupeň zpracování NOVA: 1 nezpracované, 4 vysoce zpracované. */
  nova: z.number().int().min(1).max(4).nullable(),
  /** Počet přídatných látek ("éček"). Jen když databáze zná složení. */
  additives: z.number().int().min(0).max(100).nullable(),
  /** Které to jsou, například E471. Zná je jen detail výrobku. */
  codes: z.array(z.string().max(12)).max(60),
  organic: z.boolean(),
  packaging: z.array(z.enum(packagings)),
});
export type Facts = z.infer<typeof factsSchema>;

/** Živiny, které samy se sebou nesedí, někdo opsal špatně. Radši žádné než třeba chléb se 77 g bílkovin. */
export function trusted<T extends Record<Nutrient, number | null>>(f: T): T {
  const { kcal, protein, carbs, fat, fiber, sugars, saturated } = f;
  const total = (protein ?? 0) + (carbs ?? 0) + (fat ?? 0);
  const energy = 4 * ((protein ?? 0) + (carbs ?? 0)) + 9 * (fat ?? 0) + 2 * (fiber ?? 0);
  const complete = protein !== null && carbs !== null && fat !== null;
  const wrong = total > 105 || (sugars ?? 0) > (carbs ?? 100) + 1 || (saturated ?? 0) > (fat ?? 100) + 1
    // Alkohol a sladidla v součtu chybí, proto je dovolený rozdíl velkorysý.
    || (kcal !== null && complete && Math.abs(energy - kcal) > Math.max(40, energy * 0.35)) || (kcal !== null && energy > kcal * 1.35 + 40);
  return wrong ? { ...f, ...(Object.fromEntries(nutrientKeys.map((k) => [k, null])) as Record<Nutrient, null>) } : f;
}

/** Zápis v katalogu: osm živin, NOVA, přídatné látky, bio, obal jako bity. Pořadí určuje scripts/katalog.mjs. */
export const packedFacts = z.tuple([per100, per100, per100, per100, per100, per100, per100, per100, z.number().nullable(), z.number().nullable(), z.number(), z.number()]);

export function unpackFacts(row: z.infer<typeof packedFacts>): Facts {
  const [kcal, protein, carbs, sugars, fat, saturated, fiber, salt, nova, additives, organic, packs] = row;
  return trusted({ kcal, protein, carbs, sugars, fat, saturated, fiber, salt, nova, additives, codes: [], organic: organic === 1, packaging: packagings.filter((_, i) => packs & (1 << i)) });
}

const offNames: Record<Nutrient, string> = { kcal: "energy-kcal", protein: "proteins", carbs: "carbohydrates", sugars: "sugars", fat: "fat", saturated: "saturated-fat", fiber: "fiber", salt: "salt" };
const packPatterns: Record<(typeof packagings)[number], RegExp> = {
  plastic: /plast|:pet\b|\bpp\b|\bpe\b|polystyrene|polypropylene/, glass: /glass|\bsklo|sklenic/, paper: /paper|cardboard|carton|papir/, metal: /metal|alumin|\bcan\b|steel|tin\b/,
};
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Z detailu výrobku v Open Food Facts. null = o složení ani živinách tam nic není. */
export function readFacts(raw: Record<string, unknown>): Facts | null {
  const values = (typeof raw.nutriments === "object" && raw.nutriments !== null ? raw.nutriments : {}) as Record<string, unknown>;
  const nutrient = (key: Nutrient) => {
    const n = Number(values[`${offNames[key]}_100g`] ?? Number.NaN);
    return n >= 0 && n <= (key === "kcal" ? 905 : 100) ? Math.round(n * 100) / 100 : null;
  };
  const known = Number(raw.ingredients_n) > 0;
  const codes = known ? [...new Set(strings(raw.additives_tags).flatMap((t) => /^en:(e\d{3,4}[a-z]?)/.exec(t)?.[1] ?? []).map((c) => `E${c.slice(1)}`))].slice(0, 60) : [];
  const packs = strings(raw.packaging_tags).join(" ");
  const nova = Number(raw.nova_group);
  const facts: Facts = trusted({
    ...(Object.fromEntries(nutrientKeys.map((k) => [k, nutrient(k)])) as Record<Nutrient, number | null>),
    nova: [1, 2, 3, 4].includes(nova) ? nova : null, additives: known ? codes.length : null, codes,
    organic: strings(raw.labels_tags).includes("en:organic"), packaging: packagings.filter((p) => packPatterns[p].test(packs)),
  });
  return nutrientKeys.some((k) => facts[k] !== null) || facts.nova || facts.additives !== null || facts.organic || facts.packaging.length ? facts : null;
}
