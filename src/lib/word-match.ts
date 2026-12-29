import { normalizeText } from "./text";

export const wordsOf = (text: string) => normalizeText(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Bez koncové samohlásky: "jablko" tak najde i "jablka" a "rohlíky" i "rohlík". */
const stem = (word: string) => (word.length >= 5 ? word.replace(/[aeiouy]+$/, "") : word);

/**
 * Jak dobře slova sedí na dotaz, 0 = vůbec. Každé slovo dotazu musí být začátkem některého slova textu.
 * Napřed je text, který dotazem začíná, a celá slova před začátky.
 */
export function matchScore(query: string[], words: string[]): number {
  if (!query.length) return 0;
  let score = 0;
  for (const [i, q] of query.entries()) {
    const at = words.findIndex((w) => w.startsWith(q));
    const loose = at < 0 ? words.findIndex((w) => w.startsWith(stem(q)) && w.length <= q.length + 3) : at;
    if (loose < 0) return 0;
    score += (words[loose] === q ? 6 : at >= 0 ? 4 : 2) + (loose === i ? 5 : loose < 3 ? 1 : 0);
  }
  return score / query.length;
}
