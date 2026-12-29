import type { ListItem, Purchase, PurchasedItem } from "./schemas";
import { itemKey } from "./shopping-list";

export type KnownPrices = ReadonlyMap<string, number>;
const cents = (n: number) => Math.round(n * 100) / 100;

/** Poslední cena, kterou u věci člověk zadal. Suroviny k jídlům mají pokaždé jiné množství, jejich cena se nepřenáší. */
export function lastPrices(purchases: Purchase[]): KnownPrices {
  const prices = new Map<string, number>();
  for (const { items } of newestFirst(purchases)) {
    for (const { name, price, uses } of items) if (price !== null && uses.length === 0 && !prices.has(itemKey(name))) prices.set(itemKey(name), price);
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

/** Do historie jdou ceny, které jsme u věcí v tu chvíli znali. */
export const purchasedItems = (items: ListItem[], known: KnownPrices): PurchasedItem[] =>
  items.map(({ name, category, quantity, uses, price }) => ({ name, category, quantity, uses, price: price ?? (uses.length ? null : known.get(itemKey(name)) ?? null) }));

/** "1 234,50" nebo "1234.5 Kč" na číslo. null = prázdné, undefined = nejde přečíst. */
export function parsePrice(text: string, max = 100_000): number | null | undefined {
  const clean = text.replace(/[\s\u00a0\u202f]|Kč|CZK|,-$/gi, "").replace(",", ".");
  if (!clean) return null;
  const value = Number(clean);
  return /^\d+(\.\d{1,2})?$/.test(clean) && value <= max ? value : undefined;
}
