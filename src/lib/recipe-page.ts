import { normalizeText } from "./text";

export type PageRecipe = { name: string; servings: number | null; lines: string[]; foreign: boolean };

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

const entities: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", frac12: "½", frac14: "¼", frac34: "¾", ndash: "–", mdash: "–", deg: "°",
};
function decode(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,6}\d{0,2}));/gi, (all, dec: string, hex: string, name: string) => {
    if (name) return entities[name.toLowerCase()] ?? all;
    const code = dec ? Number(dec) : Number.parseInt(hex, 16);
    return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
  });
}
const clean = (v: unknown, max: number): string =>
  typeof v === "string" || typeof v === "number"
    ? decode(decode(String(v).slice(0, 5000))).replace(/<[^>]{0,500}>/g, " ").replace(/\s+/g, " ").trim().slice(0, max)
    : "";

/** Vyřízne prvky i s obsahem. Jde textem jednou, takže ho nezpomalí ani schválně rozbitá stránka. */
function cut(html: string, tags: string): { rest: string; inside: { head: string; body: string }[] } {
  const lower = html.toLowerCase();
  const open = new RegExp(`<(${tags})(?=[\\s>/])[^>]{0,2000}>`, "g");
  const inside: { head: string; body: string }[] = [];
  let rest = "";
  let from = 0;
  for (let match = open.exec(lower); match; match = open.exec(lower)) {
    const end = lower.indexOf(`</${match[1]}`, open.lastIndex);
    rest += `${html.slice(from, match.index)} `;
    if (end < 0) return { rest, inside };
    inside.push({ head: match[0], body: html.slice(open.lastIndex, end) });
    from = end;
    open.lastIndex = end;
  }
  return { rest: rest + html.slice(from), inside };
}

function* walk(node: unknown, depth = 0): Generator<Json> {
  if (depth > 8) return;
  if (Array.isArray(node)) for (const item of node) yield* walk(item, depth + 1);
  else if (isObject(node)) {
    yield node;
    for (const value of Object.values(node)) if (typeof value === "object") yield* walk(value, depth + 1);
  }
}
const isRecipe = (node: Json) => list(node["@type"]).some((t) => typeof t === "string" && /^(https?:\/\/schema\.org\/|schema:)?recipe$/i.test(t));

/** Počet porcí, jen když je to opravdu počet lidí. "1 plech" nebo "20 ks" se na osoby přepočítat nedá. */
export function parseServings(value: unknown): number | null {
  const options = list(value).map((v) => (isObject(v) ? clean(v.value, 60) : clean(v, 60))).filter(Boolean);
  const count = (text: string) => {
    const n = Number(/\d{1,3}/.exec(text)?.[0]);
    return n >= 1 && n <= 100 ? n : null;
  };
  const named = options.find((o) => /\d/.test(o) && /porc|osob|lid|stravn|serv(es|ing)|people|person|portion/.test(normalizeText(o)));
  if (named) return count(named);
  // Samotné číslo vedle textu "20 ks" je počet kusů.
  return options.length && options.every((o) => /^\d{1,3}(\s*-\s*\d{1,3})?$/.test(o)) ? count(options[0]!) : null;
}

const ingredientLines = (value: unknown): string[] =>
  list(value)
    .flatMap((v) => (isObject(v) ? [[clean(v.amount, 40), clean(v.unitText, 20), clean(v.name ?? v.text, 160)].filter(Boolean).join(" ")] : typeof v === "string" ? v.split(/\r?\n|<br\s*\/?>|<\/li>/i).map((l) => clean(l, 200)) : []))
    .filter((l) => l.length > 1)
    .slice(0, 60);

const known = /^(cs|sk|en)\b/i;
const languageOf = (html: string) => /<html\b[^>]{0,500}\blang\s*=\s*["']?([a-z-]{2,10})/i.exec(html.slice(0, 20_000))?.[1];

function titleOf(html: string): string {
  const og = /<meta\b[^>]{0,300}property\s*=\s*["']og:title["'][^>]{0,500}>/i.exec(html)?.[0];
  const title = og && /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(og);
  return clean(title?.[1] ?? title?.[2] ?? /<title\b[^>]{0,200}>([^<]{1,300})/i.exec(html)?.[1], 200).split(/\s[|–—-]\s/)[0]!.slice(0, 60);
}

/** Recept ze schema.org: JSON-LD, pak microdata. Postup nečteme, bereme jen název, porce a suroviny. */
export function parseRecipePage(html: string): PageRecipe | null {
  const foreign = (language: unknown) => {
    const code = (typeof language === "string" && language) || languageOf(html);
    return Boolean(code) && !known.test(code!);
  };
  for (const { head, body } of cut(html, "script").inside) {
    if (!/application\/ld\+json/.test(head)) continue;
    let data: unknown;
    try {
      data = JSON.parse(body.replace(/^\s*(?:<!--|\/\/\s*<!\[CDATA\[|\/\*\s*<!\[CDATA\[\s*\*\/)|(?:-->|\/\/\s*\]\]>|\/\*\s*\]\]>\s*\*\/)\s*$/g, "").replace(/[\u0000-\u001f]+/g, " "));
    } catch {
      continue; // Poškozený blok přeskočíme, na stránce jich bývá víc.
    }
    for (const node of walk(data)) {
      if (!isRecipe(node)) continue;
      const lines = ingredientLines(node.recipeIngredient ?? node.ingredients);
      if (lines.length) return { name: clean(node.name, 60) || titleOf(html), servings: parseServings(node.recipeYield ?? node.yield), lines, foreign: foreign(node.inLanguage) };
    }
  }
  if (!/itemtype\s*=\s*["']https?:\/\/schema\.org\/recipe["']/i.test(html)) return null;
  const lines = [...html.matchAll(/<(\w{1,10})\b[^>]{0,300}itemprop\s*=\s*["'](?:recipeIngredient|ingredients)["'][^>]{0,300}>([\s\S]{0,600}?)<\/\1>/gi)].map((m) => clean(m[2], 200)).filter((l) => l.length > 1);
  const servings = /<(\w{1,10})\b[^>]{0,300}itemprop\s*=\s*["']recipeYield["'][^>]{0,300}>([\s\S]{0,200}?)<\/\1>/i.exec(html)?.[2];
  return lines.length ? { name: titleOf(html), servings: parseServings(servings), lines: lines.slice(0, 60), foreign: foreign(null) } : null;
}

const TEXT_MAX = 9000;
/** Viditelný text stránky pro AI, přednostně kolem slova "suroviny". */
export function pageText(html: string): { title: string; text: string; foreign: boolean } {
  const body = cut(html, "script|style|noscript|svg|template|nav|header|footer|iframe|select").rest.replace(/<!--|-->/g, " ");
  const text = decode(body.replace(/<[^>]{0,2000}>/g, "\n")).replace(/[ \t\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  const at = text.search(/suroviny|ingredience|budeme potřebovat|ingredients/i);
  const from = Math.max(0, at - 1500);
  return { title: titleOf(html), text: text.slice(from, from + TEXT_MAX), foreign: !known.test(languageOf(html) ?? "cs") };
}

const tokens = (text: string) => normalizeText(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Nechá jen řádky, které na stránce opravdu jsou: slova i čísla ve stejném pořadí a blízko sebe.
 * Co si AI přidá nebo co jí stránka podstrčí jako pokyn mimo svůj text, tím neprojde.
 */
export function onPage<T extends { text: string }>(lines: T[], page: string): T[] {
  const all = tokens(page);
  return lines.filter(({ text }) => {
    const wanted = tokens(text);
    if (!wanted.length || text.length > 120) return false;
    return all.some((word, start) => {
      if (word !== wanted[0]) return false;
      let next = 0;
      for (let i = start; i < all.length && i < start + wanted.length + 12; i++) if (all[i] === wanted[next]) next++;
      return next === wanted.length;
    });
  });
}
