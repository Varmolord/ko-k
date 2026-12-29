import { z } from "zod";
import { daysBetween } from "./dates";
import { sameStore } from "./deals";
import type { Purchase } from "./schemas";
import { chains } from "./stores";
import { normalizeText } from "./text";
import { matchScore, wordsOf } from "./word-match";

/** Co z účtenky opsala AI. Meze záměrně hlídá až `cleanReceipt`. */
export const aiReceiptSchema = z.object({
  isReceipt: z.boolean(),
  store: z.string().nullable(),
  branch: z.string().nullable(),
  date: z.string().nullable(),
  total: z.number().nullable(),
  items: z.array(z.object({
    text: z.string(), name: z.string(), quantity: z.number(), weighed: z.boolean(),
    /** Za celý řádek, po slevě. */
    price: z.number(), discounted: z.boolean(),
  })),
});
export type AiReceipt = z.infer<typeof aiReceiptSchema>;

export type ReceiptLine = {
  /** Přesně jak je to na účtence. */
  text: string; name: string; quantity: number; weighed: boolean; price: number; discounted: boolean;
};
export type Receipt = { store: string | null; branch: string | null; date: string | null; total: number | null; lines: ReceiptLine[] };

export const MAX_RECEIPT_LINES = 100;
const cents = (n: number) => Math.round(n * 100) / 100;
const clean = (s: string | null, max: number) => (s ?? "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** "Albert Česká republika, s.r.o." je Albert. null = obchod neznáme. */
export function chainOf(text: string): string | null {
  const words = normalizeText(text).split(/[^\p{L}\p{N}]+/u);
  return chains.find((c) => words.includes(normalizeText(c))) ?? null;
}

/** Ověří, co AI vrátila: nesmyslné datum a ceny zahodí, obchod sjednotí. null = není to účtenka. */
export function cleanReceipt(ai: AiReceipt, today: string): Receipt | null {
  const lines = ai.items.slice(0, MAX_RECEIPT_LINES).flatMap((i): ReceiptLine[] => {
    const text = clean(i.text, 80);
    const name = clean(i.name, 80) || text;
    // Záporné řádky jsou slevy a vratky, k věcem nepatří.
    if (!name || !(i.price > 0) || i.price > 100_000) return [];
    const quantity = !i.weighed && Number.isInteger(i.quantity) && i.quantity >= 1 && i.quantity <= 99 ? i.quantity : 1;
    return [{ text: text || name, name: name[0]!.toUpperCase() + name.slice(1), quantity, weighed: i.weighed, price: cents(i.price), discounted: i.discounted }];
  });
  if (!ai.isReceipt || !lines.length) return null;
  const store = clean(ai.store, 60);
  const day = z.iso.date().safeParse(ai.date?.trim()).data;
  const age = day ? daysBetween(day, today) : -1;
  return {
    store: chainOf(store) ?? (store || null),
    branch: clean(ai.branch, 60) || null,
    date: day && age >= 0 && age <= 366 ? day : null,
    total: ai.total !== null && ai.total > 0 && ai.total <= 1_000_000 ? cents(ai.total) : null,
    lines,
  };
}

/** Za kus. Tak si ceny pamatuje historie nákupů. */
export const unitPrice = (line: Pick<ReceiptLine, "price" | "quantity">) => cents(line.price / line.quantity);

/** O kolik se součet věcí liší od zaplaceného. 0 = sedí, do koruny jde o zaokrouhlení hotovosti. */
export function receiptGap(lines: Pick<ReceiptLine, "price">[], total: number | null): number {
  const gap = total === null ? 0 : cents(total - lines.reduce((sum, l) => sum + l.price, 0));
  return Math.abs(gap) <= 1 ? 0 : gap;
}

/** Pobočku sdílíme jen v podobě, kterou databáze přijme: adresa, žádné odkazy ani vzkazy. */
export const shareableBranch = (branch: string | null): string | null => {
  const text = clean(branch, 60);
  return text.length >= 2 && /^[\p{L}\p{N} ,./()-]+$/u.test(text) && !/www|http/i.test(text) ? text : null;
};

/** Nákup ze stejného dne a obchodu, který už v historii je. Obchod nemusel být vyplněný. */
export const samePurchase = (purchases: Purchase[], date: string, store: string | null): Purchase | null =>
  purchases.find((p) => p.date === date && (p.store === null || store === null || sameStore(p.store, store))) ?? null;

/** Věci ze seznamu, které jsou i na účtence: "mléko" i "Mléko polotučné, Madeta". */
export function boughtFromList<T extends { name: string }>(items: T[], bought: string[]): T[] {
  const names = bought.map(wordsOf);
  return items.filter((i) => {
    const words = wordsOf(i.name);
    // Krátké slovo musí sedět celé, jinak by "sýr" našel i syrovátku.
    return names.some((n) => words.length > 0 && words.every((w) => n.some((x) => x === w || (w.length > 4 && matchScore([w], [x]) > 0))));
  });
}
