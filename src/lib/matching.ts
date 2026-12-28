import type { Allergen, Category, Craving, Diet, FoodIdea, Health, Profile, Taste } from "./schemas";
import { normalizeText } from "./text";

const DISLIKE_PENALTY = 60;
const CRAVING_BONUS = 30;
const LIKE_BONUS = 20;
const LOVE_BONUS = 40;
const STRONG = 3;

export type Recommendation = {
  idea: FoodIdea;
  score: number;
  /** Důvody spočítané z profilu: oblíbené suroviny a výrazné chutě. */
  liked: string[];
  tastes: Taste[];
  disliked: string[];
  allergensUnknown: boolean;
  dietUnknown: boolean;
  /** Uživatel má platnou slevu na tuhle kategorii. */
  deal: boolean;
};

export type Hidden = { idea: FoodIdea; allergens: Allergen[]; diets: Diet[] };

/** Alergeny z profilu, které produkt obsahuje. */
export function conflictingAllergens(idea: FoodIdea, allergies: Allergen[]): Allergen[] {
  return (idea.allergens ?? []).filter((a) => allergies.includes(a));
}

/** Shoda chuti 0–100, počítaná jen z chutí, které uživatel ohodnotil. */
function tasteMatch(idea: FoodIdea, profile: Profile): number {
  const rated = (Object.entries(idea.tastes) as [Taste, number][]).flatMap(([taste, level]) => {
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
  ideas: FoodIdea[],
  /** Názvy v jazyce uživatele, podle nich se poznají dřívější Líbí a Nelíbí. */
  nameOf: (idea: FoodIdea) => string,
  profile: Profile,
  health: Pick<Health, "allergies" | "diets"> | null,
  craving: Craving | null,
  dealCategories: readonly Category[] = [],
): { items: Recommendation[]; hidden: Hidden[] } {
  const hidden: Hidden[] = [];
  const items: Recommendation[] = [];
  const ingredients = (entries: Profile["likes"]) => entries.map((e) => e.ingredient);
  const likes = ingredients(profile.likes);
  const dislikes = ingredients(profile.dislikes);
  const rated = (entries: Profile["likes"]) => new Set(entries.map((e) => normalizeText(e.label)));
  const loved = profile.likes.filter((e) => e.love);
  const lovedIngredients = ingredients(loved);
  const lovedNames = rated(loved);
  const likedNames = rated(profile.likes);
  const dislikedNames = rated(profile.dislikes);
  const never = rated(profile.dislikes.filter((e) => e.never));

  for (const idea of ideas) {
    if (craving && !idea.cravings.includes(craving)) continue;
    const name = normalizeText(nameOf(idea));
    if (never.has(name)) continue;
    const allergens = conflictingAllergens(idea, health?.allergies ?? []);
    const { suitableFor } = idea;
    const diets = suitableFor ? (health?.diets ?? []).filter((d) => !suitableFor.includes(d)) : [];
    if (allergens.length || diets.length) {
      hidden.push({ idea, allergens, diets });
      continue;
    }
    const disliked = idea.ingredients.filter((i) => dislikes.includes(i));
    const liked = idea.ingredients.filter((i) => likes.includes(i) && !disliked.includes(i));
    const isLoved = lovedNames.has(name) || liked.some((i) => lovedIngredients.includes(i));
    const isLiked = liked.length > 0 || likedNames.has(name);
    const tastes = (Object.entries(idea.tastes) as [Taste, number][])
      .filter(([taste, level]) => level >= STRONG && (profile.tastes[taste] ?? 0) >= STRONG)
      .map(([taste]) => taste);
    items.push({
      idea,
      score:
        tasteMatch(idea, profile) + (craving ? CRAVING_BONUS : 0) + (isLoved ? LOVE_BONUS : isLiked ? LIKE_BONUS : 0) -
        (disliked.length || dislikedNames.has(name) ? DISLIKE_PENALTY : 0),
      liked,
      tastes,
      disliked,
      allergensUnknown: idea.allergens === null,
      deal: dealCategories.includes(idea.category),
      dietUnknown: suitableFor === null && (health?.diets.length ?? 0) > 0,
    });
  }
  // Sleva rozhoduje jen mezi tipy, které sedí stejně. Chuť ani alergie nepřebije.
  items.sort((a, b) => Math.round(b.score) - Math.round(a.score) || Number(b.deal) - Number(a.deal));
  return { items, hidden };
}
