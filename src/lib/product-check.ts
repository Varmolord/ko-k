import { allergensInText, dietConflicts } from "./allergens";
import { ingredients, isIngredientId } from "./foods";
import type { Allergen, Diet, UserData } from "./schemas";
import { normalizeText } from "./text";

export type Checkable = { name: string; ingredients: string | null; allergens: Allergen[] | null; traces: Allergen[] };

/** Čemu z profilu výrobek odporuje. Alergie a diety jsou zákaz, "nemám rád" upozornění. */
export function checkProduct(p: Checkable, { health, profile }: Pick<UserData, "health" | "profile">) {
  const words = `${p.name}, ${p.ingredients ?? ""}`;
  const contains = [...new Set([...(p.allergens ?? []), ...p.traces, ...allergensInText(words)])];
  const plain = ` ${normalizeText(words).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const mentions = (term: string) => {
    const clean = normalizeText(term).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    return clean.length > 2 && plain.includes(` ${clean} `);
  };
  const disliked = profile.dislikes.filter((d) =>
    [d.label, ...(d.ingredient ? (isIngredientId(d.ingredient) ? ingredients[d.ingredient] : [d.ingredient]) : [])].some(mentions));
  return {
    allergens: contains.filter((a): a is Allergen => health?.allergies.includes(a) ?? false),
    diets: dietConflicts(words, contains).filter((d): d is Diet => health?.diets.includes(d) ?? false),
    disliked: disliked.map((d) => d.label),
    never: disliked.some((d) => d.never),
  };
}
