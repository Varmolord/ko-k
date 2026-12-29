import { goods } from "@/data/goods";
import type { HistoryEntry } from "./frequent";
import type { Category } from "./schemas";
import { itemKey } from "./shopping-list";
import { matchScore, wordsOf } from "./word-match";

export type Suggestion = { name: string; category: Category };
const index = goods.map((g) => ({ ...g, words: { cs: wordsOf(g.cs), en: wordsOf(g.en) } }));

/** Obecné zboží a věci, které člověk už kupoval. Běží v zařízení, takže i bez signálu. */
export function suggestGoods(query: string, locale: "cs" | "en", history: HistoryEntry[] = [], limit = 5): Suggestion[] {
  const q = wordsOf(query);
  const other = locale === "cs" ? "en" : "cs";
  const found = [
    // Vlastní zvyk má před obecným slovem přednost.
    ...history.map((h) => ({ name: h.name, category: h.category, score: matchScore(q, wordsOf(h.name)) * 1.3 })),
    ...index.map((g) => ({ name: g[locale], category: g.category, score: Math.max(matchScore(q, g.words[locale]), matchScore(q, g.words[other]) * 0.7) })),
  ].filter((f) => f.score > 0).sort((a, b) => b.score - a.score || a.name.length - b.name.length);
  const seen = new Set<string>();
  return found.flatMap(({ name, category }) => {
    const key = itemKey(name);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ name, category }];
  }).slice(0, limit);
}
