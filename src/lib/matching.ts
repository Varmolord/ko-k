import type { Allergen, Craving, Diet, Health, Product, Profile, Taste } from "./schemas";

const DISLIKE_PENALTY = 60;
const CRAVING_BONUS = 30;
const LIKE_BONUS = 20;
const STRONG = 3;

export type Recommendation = {
  product: Product;
  score: number;
  /** Důvody spočítané z profilu: oblíbené suroviny a výrazné chutě. */
  liked: string[];
  tastes: Taste[];
  disliked: string[];
  allergensUnknown: boolean;
  dietUnknown: boolean;
};

export type Hidden = { product: Product; allergens: Allergen[]; diets: Diet[] };

/** Alergeny z profilu, které produkt obsahuje. */
export function conflictingAllergens(product: Product, allergies: Allergen[]): Allergen[] {
  return (product.allergens ?? []).filter((a) => allergies.includes(a));
}

/** Shoda chuti 0–100, počítaná jen z chutí, které uživatel ohodnotil. */
function tasteMatch(product: Product, profile: Profile): number {
  const rated = (Object.entries(product.tastes) as [Taste, number][]).flatMap(([taste, level]) => {
    const own = profile.tastes[taste];
    return own === undefined ? [] : [{ level, own }];
  });
  const total = rated.reduce((sum, r) => sum + r.level, 0);
  return total === 0 ? 50 : (rated.reduce((sum, r) => sum + r.level * r.own, 0) / (total * 5)) * 100;
}

/**
 * Alergie a dieta jsou tvrdý zákaz, "nemám rád" silná penalizace.
 * Produkt s neznámým složením projde, ale nese příznak a rozhraní
 * u něj musí ukázat varování.
 */
export function recommend(
  products: Product[],
  profile: Profile,
  health: Pick<Health, "allergies" | "diets"> | null,
  craving: Craving | null,
): { items: Recommendation[]; hidden: Hidden[] } {
  const hidden: Hidden[] = [];
  const items: Recommendation[] = [];
  const ingredients = (entries: Profile["likes"]) => entries.map((e) => e.ingredient);
  const likes = ingredients(profile.likes);
  const dislikes = ingredients(profile.dislikes);

  for (const product of products) {
    if (craving && !product.cravings.includes(craving)) continue;
    const allergens = conflictingAllergens(product, health?.allergies ?? []);
    const { suitableFor } = product;
    const diets = suitableFor ? (health?.diets ?? []).filter((d) => !suitableFor.includes(d)) : [];
    if (allergens.length || diets.length) {
      hidden.push({ product, allergens, diets });
      continue;
    }
    const disliked = product.ingredients.filter((i) => dislikes.includes(i));
    const liked = product.ingredients.filter((i) => likes.includes(i) && !disliked.includes(i));
    const tastes = (Object.entries(product.tastes) as [Taste, number][])
      .filter(([taste, level]) => level >= STRONG && (profile.tastes[taste] ?? 0) >= STRONG)
      .map(([taste]) => taste);
    items.push({
      product,
      score:
        tasteMatch(product, profile) + (craving ? CRAVING_BONUS : 0) + (liked.length ? LIKE_BONUS : 0) -
        (disliked.length ? DISLIKE_PENALTY : 0),
      liked,
      tastes,
      disliked,
      allergensUnknown: product.allergens === null,
      dietUnknown: suitableFor === null && (health?.diets.length ?? 0) > 0,
    });
  }
  items.sort((a, b) => b.score - a.score);
  return { items, hidden };
}

/** Porovnání textu bez ohledu na diakritiku a velikost písmen. */
export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}
