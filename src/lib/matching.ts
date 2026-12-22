import type { Allergen, Craving, Product, Profile } from "./schemas";

const DISLIKE_PENALTY = 60;
const CRAVING_BONUS = 30;

export type Recommendation = {
  product: Product;
  score: number;
  disliked: string[];
  allergensUnknown: boolean;
};

/** Alergeny z profilu, které produkt obsahuje. */
export function conflictingAllergens(product: Product, allergies: Allergen[]): Allergen[] {
  return (product.allergens ?? []).filter((a) => allergies.includes(a));
}

/** Shoda chuti produktu s profilem v rozsahu 0–100. */
function tasteMatch(product: Product, profile: Profile): number {
  const entries = Object.entries(product.tastes) as [keyof Profile["tastes"], number][];
  const total = entries.reduce((sum, [, level]) => sum + level, 0);
  if (total === 0) return 50;
  return (entries.reduce((sum, [taste, level]) => sum + level * profile.tastes[taste], 0) / (total * 5)) * 100;
}

/**
 * Alergie je tvrdý zákaz, "nemám rád" silná penalizace.
 * Produkt s neznámými alergeny projde, ale nese příznak allergensUnknown
 * a rozhraní u něj musí ukázat varování.
 */
export function recommend(
  products: Product[],
  profile: Profile,
  craving: Craving | null,
): { items: Recommendation[]; hidden: Product[] } {
  const hidden: Product[] = [];
  const items: Recommendation[] = [];
  for (const product of products) {
    if (craving && !product.cravings.includes(craving)) continue;
    if (conflictingAllergens(product, profile.allergies).length > 0) {
      hidden.push(product);
      continue;
    }
    const disliked = product.ingredients.filter((i) => profile.dislikes.includes(i));
    const score =
      tasteMatch(product, profile) + (craving ? CRAVING_BONUS : 0) - (disliked.length ? DISLIKE_PENALTY : 0);
    items.push({ product, score, disliked, allergensUnknown: product.allergens === null });
  }
  items.sort((a, b) => b.score - a.score);
  return { items, hidden };
}

/** Porovnání textu bez ohledu na diakritiku a velikost písmen. */
export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}
