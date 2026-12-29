import { z } from "zod";
import { allergensInText, dietConflicts } from "./allergens";
import { daysBetween } from "./dates";
import { matchFood } from "./foods";
import { categorySchema, type Allergen, type Diet, type Health, type ListItem, type Profile } from "./schemas";
import { itemKey } from "./shopping-list";
import { normalizeText } from "./text";

export const historyEntrySchema = z.object({
  name: z.string().min(1).max(80),
  category: categorySchema,
  /** V kolika dnech věc přibyla na seznam. Tři přidání za jeden nákup jsou jeden den. */
  days: z.number().int().positive(),
  last: z.iso.date(),
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

const MAX = 200;
/** Za tolik dní klesne váha na polovinu, ať nabídka sleduje, co se kupuje teď. */
const HALF_LIFE = 60;
const score = (e: HistoryEntry, today: string) => e.days * 0.5 ** (Math.max(0, daysBetween(e.last, today)) / HALF_LIFE);
const byScore = (today: string) => (a: HistoryEntry, b: HistoryEntry) => score(b, today) - score(a, today);

export function remember(entries: HistoryEntry[], items: Pick<ListItem, "name" | "category">[], today: string): HistoryEntry[] {
  const all = new Map(entries.map((e) => [itemKey(e.name), e]));
  for (const { name, category } of items) {
    const known = all.get(itemKey(name));
    all.set(itemKey(name), { name, category, days: known ? known.days + Number(known.last !== today) : 1, last: today });
  }
  return [...all.values()].sort(byScore(today)).slice(0, MAX);
}

/** Jednou přidaná věc ještě není častá, třeba dárek. */
export const frequent = (entries: HistoryEntry[], today: string): HistoryEntry[] => entries.filter((e) => e.days > 1).sort(byScore(today));

/** Čemu z alergií a diet potravina podle názvu odporuje. */
export function healthConflicts(name: string, health: Pick<Health, "allergies" | "diets"> | null): { allergens: Allergen[]; diets: Diet[] } {
  const contains = allergensInText(name);
  return {
    allergens: contains.filter((a) => health?.allergies.includes(a)),
    diets: dietConflicts(name, contains).filter((d) => health?.diets.includes(d)),
  };
}

/** Nemá rád: stejná surovina, nebo slovo z "nemám rád" v názvu. Hlavní surovina nemilovaného jídla vadit nemusí. */
export function isDisliked(name: string, dislikes: Profile["dislikes"]): boolean {
  const text = ` ${normalizeText(name).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const match = matchFood(name);
  return dislikes.some((d) => text.includes(` ${normalizeText(d.label)} `) || (d.kind === "ingredient" && match.type === "ingredient" && d.ingredient === match.id));
}
