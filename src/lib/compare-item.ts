import { goalFit } from "./goals";
import { durabilityUnits, type CompareItem, type ComparedProduct, type Goal } from "./schemas";

const nutriPoints = { a: 100, b: 75, c: 50, d: 25, e: 0 } as const;

/** Cíl, podle kterého jde aspoň jeden z výrobků posoudit. Jinak se složení řídí Nutri-Score. */
export const byGoal = (items: CompareItem[], goals: readonly Goal[]) => items.some((i) => goalFit(i, goals) !== null);

/**
 * Převod na čísla pro výpočet skóre. Neuvedený údaj zůstává null.
 * Složení se s `goals` počítá podle cíle člověka, bez nich podle Nutri-Score.
 */
export function toCompared(item: CompareItem, goals: readonly Goal[] | null = null): ComparedProduct {
  return {
    id: item.key,
    price: item.price,
    amount: item.amount,
    quality: item.quality,
    composition: goals ? goalFit(item, goals) : item.nutriscore && nutriPoints[item.nutriscore],
    durability: item.durability && item.durability.value * durabilityUnits[item.durability.unit],
    warranty: item.warranty,
  };
}

export function emptyItem(key: string, name: string, loadedAt: string): CompareItem {
  return {
    key, name, brand: null, source: "manual", url: null, loadedAt, price: null, foreignCurrency: null, store: null, inStock: null, amount: null, quality: null,
    ratingCount: null, nutriscore: null, facts: null, durability: null, warranty: null, extra: [], allergens: null, traces: [], ingredients: null,
    category: null, manual: [],
  };
}
