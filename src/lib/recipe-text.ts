import { parseServings } from "./recipe-page";
import { normalizeText } from "./text";

export type TextRecipe = { name: string; servings: number | null; lines: string[]; note: string | null };

const start = /^(suroviny|ingredience|budeme potrebovat|budete potrebovat|potrebujeme|co budes potrebovat|ingredients)\b/;
const end = /^(postup|priprava|pracovni postup|navod|jak na to|instructions|method|directions|preparation)\b/;
const servingLine = /\d+\s*(porc|osob|lid|serv|people|person|portion)|(porc\w*|pocet osob|pro|serves|servings)\s*:?\s*\d+/;
const bullet = /^[\s•·▪●○*–—-]+(?=\S)|^\d+[.)]\s+(?=\p{L})/u;
const amount = /^(\d|[½¼¾⅓⅔]|(pul|ctvrt|spetka|hrst|lzic|lzick|hrnek|a pinch|half)\b)/;

/**
 * Recept z vloženého textu bez AI. Když je v něm nadpis Suroviny, bereme řádky pod ním. Jinak jen řádky,
 * které začínají množstvím, a těch musí být aspoň dva. null = nepoznali jsme ho.
 */
export function recipeFromText(text: string): TextRecipe | null {
  const rows = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim());
  const plain = rows.map(normalizeText);
  const from = plain.findIndex((l) => start.test(l) && l.length < 60);
  const to = plain.findIndex((l, i) => i > from && end.test(l) && l.length < 60);
  const clean = (l: string) => l.replace(bullet, "").trim();

  let picked: number[];
  if (from >= 0) {
    picked = rows.flatMap((l, i) => (i > from && (to < 0 || i < to) && l && l.length <= 120 && !/:$/.test(l) && !servingLine.test(plain[i]!) ? [i] : []));
    // "Suroviny: 2 vejce, 100 g mouky" na jednom řádku.
    const inline = rows[from]!.split(":").slice(1).join(":").trim();
    if (inline.length > 3 && !picked.length) return finish(inline.split(/\s*[,;]\s*(?=\d)|\s*;\s*/), from);
  } else {
    picked = rows.flatMap((l, i) => (l && l.length <= 90 && (to < 0 || i < to) && amount.test(normalizeText(clean(l))) && !servingLine.test(plain[i]!) && !/^\d+[.)]\s/.test(l) ? [i] : []));
    if (picked.length < 2) return null;
  }
  return picked.length ? finish(picked.map((i) => clean(rows[i]!)), from >= 0 ? from : picked[0]!) : null;

  function finish(lines: string[], first: number): TextRecipe {
    const title = rows.find((l, i) => i < first && l && !servingLine.test(plain[i]!) && l.length <= 100) ?? "";
    const servings = parseServings(rows.find((_, i) => servingLine.test(plain[i]!) && rows[i]!.length < 80)?.replace(/\bpro\s+(\d+)\b/i, "$1 osob") ?? null);
    const last = picked?.at(-1) ?? first;
    const rest = (to >= 0 ? rows.slice(to) : rows.slice(last + 1)).join("\n").trim();
    return { name: title.replace(/:$/, "").slice(0, 60).trim(), servings, lines: lines.map((l) => l.slice(0, 200)).filter((l) => l.length > 1).slice(0, 60), note: rest || null };
  }
}
