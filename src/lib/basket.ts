import { daysBetween } from "./dates";
import { sameStore } from "./deals";
import type { ListItem, Purchase, PurchasedItem } from "./schemas";
import { itemKey } from "./shopping-list";

export type KnownPrices = ReadonlyMap<string, number>;
const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * Poslední cena, kterou u věci člověk zadal. Suroviny k jídlům mají pokaždé jiné množství, jejich cena se nepřenáší.
 * S obchodem mají přednost ceny z něj, `only` ostatní obchody vynechá úplně.
 */
export function lastPrices(purchases: Purchase[], store: string | null = null, only = false): KnownPrices {
  const prices = new Map<string, number>();
  const here = (p: Purchase) => Boolean(store && p.store && sameStore(p.store, store));
  const sorted = newestFirst(purchases);
  for (const { items } of [...(store ? sorted.filter(here) : []), ...(store && only ? [] : sorted)]) {
    for (const { name, price, uses, bought } of items) if (bought && price !== null && uses.length === 0 && !prices.has(itemKey(name))) prices.set(itemKey(name), price);
  }
  return prices;
}

/** Cena řádku. `remembered`: není zadaná teď, je z minulého nákupu. null = neuvedeno, nikdy nehádáme. */
export function linePrice(item: Pick<ListItem, "name" | "quantity" | "uses" | "price">, known: KnownPrices): { value: number; remembered: boolean } | null {
  const each = item.price ?? (item.uses.length ? undefined : known.get(itemKey(item.name)));
  return each === undefined ? null : { value: cents(each * item.quantity), remembered: item.price === null };
}

/** Součet jen ze známých cen a počet věcí, u kterých cena chybí. */
export function basketTotal(items: Parameters<typeof linePrice>[0][], known: KnownPrices) {
  const prices = items.map((i) => linePrice(i, known));
  return { sum: cents(prices.reduce((sum, p) => sum + (p?.value ?? 0), 0)), missing: prices.filter((p) => !p).length, remembered: prices.some((p) => p?.remembered) };
}

export const newestFirst = (purchases: Purchase[]): Purchase[] => [...purchases].sort((a, b) => b.date.localeCompare(a.date));

/** Kolik se v měsíci (RRRR-MM) zaplatilo a u kolika nákupů částka chybí. */
export function monthSpending(purchases: Purchase[], month: string) {
  const inMonth = purchases.filter((p) => p.date.startsWith(month));
  return { paid: cents(inMonth.reduce((sum, p) => sum + (p.total ?? 0), 0)), count: inMonth.length, missing: inMonth.filter((p) => p.total === null).length };
}

/** Do historie jdou zadané ceny a ceny známé ze stejného obchodu. Cena z Lidlu se nesmí zapsat jako cena v Bille. */
export const purchasedItems = (items: ListItem[], known: KnownPrices, bought = true): PurchasedItem[] =>
  items.map(({ id, name, category, quantity, uses, price }) => ({
    bought, ...(!bought && { id }), name, category, quantity, uses, price: price ?? (uses.length ? null : known.get(itemKey(name)) ?? null) }));

/** "1 234,50" nebo "1234.5 Kč" na číslo. null = prázdné, undefined = nejde přečíst. */
export function parsePrice(text: string, max = 100_000): number | null | undefined {
  const clean = text.replace(/[\s\u00a0\u202f]|Kč|CZK|,-$/gi, "").replace(",", ".");
  if (!clean) return null;
  const value = Number(clean);
  return /^\d+(\.\d{1,2})?$/.test(clean) && value <= max ? value : undefined;
}

/** Poslední známá cena věci v jednom obchodě. */
export type StorePrice = { store: string; price: number; date: string };
const COMPARE_DAYS = 180;
const MAX_COMPARED = 4;

/** Ceny z vlastních nákupů po obchodech, od nejnižší. Starší než půl roku už nic neříkají. */
export function pricesByStore(purchases: Purchase[], today: string): ReadonlyMap<string, StorePrice[]> {
  const all = new Map<string, StorePrice[]>();
  for (const { store, date, items } of newestFirst(purchases)) {
    if (!store || daysBetween(date, today) > COMPARE_DAYS) continue;
    for (const { name, price, uses, bought } of items) {
      if (!bought || price === null || uses.length) continue;
      const known = all.get(itemKey(name)) ?? [];
      if (!known.some((k) => sameStore(k.store, store))) all.set(itemKey(name), [...known, { store, price, date }]);
    }
  }
  for (const [key, prices] of all) all.set(key, prices.toSorted((a, b) => a.price - b.price));
  return all;
}

/**
 * Kde seznam vyjde nejlevněji. Sčítá jen věci, u kterých známe cenu ve všech porovnaných obchodech,
 * jinak by vyhrál ten, o kterém toho víme nejmíň. null = není z čeho porovnávat.
 */
export function compareStores(items: Pick<ListItem, "name" | "quantity" | "uses" | "done">[], byStore: ReturnType<typeof pricesByStore>) {
  const wanted = items.filter((i) => !i.done && i.uses.length === 0);
  const priced = wanted.map((i) => ({ quantity: i.quantity, prices: byStore.get(itemKey(i.name)) ?? [] }));
  const at = (prices: StorePrice[], store: string) => prices.find((p) => sameStore(p.store, store));
  let stores = priced.flatMap((p) => p.prices.map((x) => x.store))
    .reduce<string[]>((all, s) => (all.some((x) => sameStore(x, s)) ? all : [...all, s]), [])
    .map((store) => ({ store, known: priced.filter((p) => at(p.prices, store)).length }))
    .sort((a, b) => b.known - a.known).slice(0, MAX_COMPARED).map((s) => s.store);
  for (; stores.length > 1; stores = stores.slice(0, -1)) {
    const common = priced.filter((p) => stores.every((s) => at(p.prices, s)));
    if (common.length < Math.min(2, wanted.length)) continue;
    const sums = stores.map((store) => ({ store, sum: cents(common.reduce((sum, p) => sum + at(p.prices, store)!.price * p.quantity, 0)) }));
    return {
      stores: sums.sort((a, b) => a.sum - b.sum), compared: common.length, total: wanted.length,
      oldest: common.flatMap((p) => stores.map((s) => at(p.prices, s)!.date)).sort()[0]!,
    };
  }
  return null;
}
