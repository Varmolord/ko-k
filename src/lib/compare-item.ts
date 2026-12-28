import { durabilityUnits, type CompareItem, type ComparedProduct } from "./schemas";

const nutriPoints = { a: 100, b: 75, c: 50, d: 25, e: 0 } as const;

/** Převod na čísla pro výpočet skóre. Neuvedený údaj zůstává null. */
export function toCompared(item: CompareItem): ComparedProduct {
  return {
    id: item.key,
    price: item.price,
    amount: item.amount,
    quality: item.quality,
    composition: item.nutriscore && nutriPoints[item.nutriscore],
    durability: item.durability && item.durability.value * durabilityUnits[item.durability.unit],
    warranty: item.warranty,
  };
}

export function emptyItem(key: string, name: string, loadedAt: string): CompareItem {
  return {
    key, name, brand: null, source: "manual", url: null, loadedAt, price: null, foreignCurrency: null, store: null, inStock: null, amount: null, quality: null,
    ratingCount: null, nutriscore: null, durability: null, warranty: null, extra: [], allergens: null, traces: [], ingredients: null,
    category: null, manual: [],
  };
}
