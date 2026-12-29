import { shoppingAmount, type Unit } from "./recipes";
import { sameStore } from "./deals";
import type { ItemUse, ListItem } from "./schemas";
import { normalizeText } from "./text";

export type Need = Pick<ListItem, "name" | "category"> & { amount: number; unit: Unit };

const MAX_USES = 20;
const MAX_ITEMS = 500;
const round = (n: number) => Math.max(0.01, Math.round(n * 100) / 100);

const sameThing: Record<string, string> = {
  chleba: "chleb", vajicka: "vejce", rohliky: "rohlik", housky: "houska", jogurty: "jogurt", banany: "banan", jablka: "jablko", citrony: "citron", zarovky: "zarovka",
};
/** Podle čeho poznáme, že jde o stejnou věc: název bez diakritiky, "chleba" i "chléb". */
export function itemKey(name: string): string {
  const text = normalizeText(name);
  return sameThing[text] ?? text;
}

export type NewItem = Omit<ListItem, "id" | "done" | "uses" | "listId" | "price"> & { price?: number | null };
export type Added = {
  item: ListItem;
  /** "more": zvýšil se počet. "have": věc už tu je kvůli jídlu a její množství plyne z receptu. "full": seznam je plný. */
  kind: "new" | "more" | "have" | "full";
  /** O kolik kusů přibylo. */
  count: number;
  /** Položka neměla obchod a dostala ho od nového zápisu. */
  storeSet: boolean;
};

/**
 * Přidá věci na seznam. Co už na něm čeká, nezdvojí, jen zvýší počet. Hotové položky nechá být:
 * jsou v košíku, ve sdíleném seznamu možná v cizím, a nový zápis znamená, že je potřeba další.
 */
export function mergeItems(items: ListItem[], inputs: NewItem[], newId: () => string, separate = false, max = MAX_ITEMS): { results: Added[]; changed: ListItem[] } {
  const all = [...items];
  const changed = new Map<string, ListItem>();
  const results = inputs.map((input): Added => {
    const name = input.name.trim().slice(0, 80);
    const matches = separate ? [] : all.filter((i) => !i.done && itemKey(i.name) === itemKey(name) && (!i.store || !input.store || sameStore(i.store, input.store)));
    const own = matches.find((i) => i.uses.length === 0);
    if (own) {
      const item = { ...own, quantity: Math.min(99, own.quantity + input.quantity), store: own.store ?? input.store, price: input.price ?? own.price };
      all[all.indexOf(own)] = item;
      changed.set(item.id, item);
      return { item, kind: "more", count: item.quantity - own.quantity, storeSet: own.store !== item.store };
    }
    // Jeden kus bez dalšího upřesnění je tatáž potřeba. Víc kusů je nákup navíc k jídlu.
    if (matches[0] && input.quantity === 1) return { item: matches[0], kind: "have", count: 0, storeSet: false };
    const item: ListItem = { ...input, name, id: newId(), done: false, uses: [], listId: null, price: input.price ?? null };
    if (all.length >= max) return { item, kind: "full", count: 0, storeSet: false };
    all.push(item);
    changed.set(item.id, item);
    return { item, kind: "new", count: item.quantity, storeSet: false };
  });
  return { results, changed: [...changed.values()] };
}

/** Vezme zpátky jen to, co přidání udělalo. Co se s položkou stalo mezitím, zůstane. */
export function undoAdd(items: ListItem[], results: Added[]): { save: ListItem[]; remove: string[] } {
  const save = new Map<string, ListItem>();
  const remove = new Set(results.filter((r) => r.kind === "new").map((r) => r.item.id));
  for (const { item: { id }, kind, count, storeSet } of results) {
    const current = save.get(id) ?? items.find((i) => i.id === id);
    if (kind === "more" && current && !remove.has(id)) save.set(id, { ...current, quantity: Math.max(1, current.quantity - count), ...(storeSet && { store: null }) });
  }
  return { save: [...save.values()], remove: [...remove].filter((id) => items.some((i) => i.id === id)) };
}

/**
 * Přidá suroviny jídla do seznamu. Když tam surovina už je a není koupená, jen k ní
 * připíše další jídlo. Stejné jídlo znovu přepíše svoje množství, nezdvojí ho.
 */
export function addDish(items: ListItem[], dish: string, needs: Need[], newId: () => string, max = MAX_ITEMS): { items: ListItem[]; changed: ListItem[] } {
  const label = dish.trim().slice(0, 60);
  const byName = new Map<string, { need: Need; uses: ItemUse[] }>();
  for (const need of needs) {
    const key = itemKey(need.name);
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
    const index = result.findIndex((i) => !i.done && i.quantity === 1 && i.uses.length < MAX_USES && itemKey(i.name) === key);
    const current = result[index];
    const item: ListItem = current
      ? { ...current, uses: [...current.uses.filter((u) => normalizeText(u.dish) !== normalizeText(label)), ...uses].slice(0, MAX_USES), price: null }
      : { id: newId(), name: need.name.slice(0, 80), category: need.category, quantity: 1, store: null, done: false, uses, listId: null, price: null };
    if (current) result[index] = item;
    else if (result.length < max) result.push(item);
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
