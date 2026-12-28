import { shoppingAmount, type Unit } from "./recipes";
import type { ItemUse, ListItem } from "./schemas";
import { normalizeText } from "./text";

export type Need = Pick<ListItem, "name" | "category"> & { amount: number; unit: Unit };

const MAX_USES = 20;
const round = (n: number) => Math.max(0.01, Math.round(n * 100) / 100);

/**
 * Přidá suroviny jídla do seznamu. Když tam surovina už je a není koupená, jen k ní
 * připíše další jídlo. Stejné jídlo znovu přepíše svoje množství, nezdvojí ho.
 */
export function addDish(items: ListItem[], dish: string, needs: Need[], newId: () => string): { items: ListItem[]; changed: ListItem[] } {
  const label = dish.trim().slice(0, 60);
  const byName = new Map<string, { need: Need; uses: ItemUse[] }>();
  for (const need of needs) {
    const key = normalizeText(need.name);
    const entry = byName.get(key) ?? { need, uses: [] };
    const same = entry.uses.find((u) => u.unit === need.unit);
    if (same) same.amount = round(same.amount + need.amount);
    else entry.uses.push({ dish: label, amount: round(need.amount), unit: need.unit });
    byName.set(key, entry);
  }

  const result = [...items];
  const changed: ListItem[] = [];
  for (const [key, { need, uses }] of byName) {
    // Ručně zvýšený počet kusů nese vlastní informaci, takovou položku neslučujeme.
    const index = result.findIndex((i) => !i.done && i.quantity === 1 && i.uses.length < MAX_USES && normalizeText(i.name) === key);
    const current = result[index];
    const item: ListItem = current
      ? { ...current, uses: [...current.uses.filter((u) => normalizeText(u.dish) !== normalizeText(label)), ...uses].slice(0, MAX_USES) }
      : { id: newId(), name: need.name.slice(0, 80), category: need.category, quantity: 1, store: null, done: false, uses };
    if (current) result[index] = item;
    else if (result.length < 500) result.push(item);
    else continue;
    changed.push(item);
  }
  return { items: result, changed };
}

/** Kolik koupit dohromady: sečte přesné potřeby a zaokrouhlí až součet. */
export function totals(uses: ItemUse[]): { amount: number; unit: Unit }[] {
  const sums = new Map<Unit, number>();
  for (const u of uses) sums.set(u.unit, (sums.get(u.unit) ?? 0) + u.amount);
  return [...sums].map(([unit, sum]) => ({ unit, amount: shoppingAmount(round(sum), unit) }));
}
