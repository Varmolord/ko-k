import type { AiDishLine } from "./ai";
import { categoryFor } from "./art";
import { ingredientInfo, matchFood, type IngredientId } from "./foods";
import { clovesToGrams, type RawLine, type Unit } from "./recipes";
import { hasFoodNoun, nominative } from "./czech-names";
import { normalizeText } from "./text";

/** Řádek receptu rozebraný v kódu. `amount` null = množství nejde převést na nákup. */
export type ParsedLine = {
  name: string;
  /** Celý původní řádek. Alergeny hledáme v něm, ne jen ve zkráceném názvu. */
  text: string;
  amount: number | null;
  unit: Unit;
  /** Jak je množství v receptu napsané, když jsme ho převedli nebo neznáme. */
  note: string | null;
  canned?: string;
};

const MAX_LINES = 40;
const MAX_TOTAL = 100_000;

type Measure =
  | { kind: "exact"; unit: "g" | "ml"; factor: number }
  | { kind: "spoon"; ml: number }
  | { kind: "piece" | "clove" | "can" | "vague" };

const measures: [RegExp, Measure][] = [
  [/^(g|gr|gram(u|y)?|grams)$/, { kind: "exact", unit: "g", factor: 1 }],
  [/^(kg|kil[oa]|kilogram\w*)$/, { kind: "exact", unit: "g", factor: 1000 }],
  [/^(dkg|dag|deka|dek)$/, { kind: "exact", unit: "g", factor: 10 }],
  [/^(oz|ounces?)$/, { kind: "exact", unit: "g", factor: 28.35 }],
  [/^(lbs?|pounds?)$/, { kind: "exact", unit: "g", factor: 453.6 }],
  [/^(ml|mililitr\w*|millilit(er|re)s?)$/, { kind: "exact", unit: "ml", factor: 1 }],
  [/^cl$/, { kind: "exact", unit: "ml", factor: 10 }],
  [/^(dl|decilitr\w*)$/, { kind: "exact", unit: "ml", factor: 100 }],
  [/^(l|litr\w*|lit(er|re)s?)$/, { kind: "exact", unit: "ml", factor: 1000 }],
  [/^(lzick\w*|lzicek|kl|tsps?|teaspoons?)$/, { kind: "spoon", ml: 5 }],
  [/^(lzic[ei]?|lz|pl|tbsps?|tbs|tablespoons?)$/, { kind: "spoon", ml: 15 }],
  [/^(hrnek|hrnk\w+|hrnic\w+|salek|salk\w+)$/, { kind: "spoon", ml: 250 }],
  [/^cups?$/, { kind: "spoon", ml: 240 }],
  [/^(strouzek|strouzk\w+|cloves?)$/, { kind: "clove" }],
  [/^(plechov\w+|konzerv\w+|cans?|tins?)$/, { kind: "can" }],
  [/^(ks|kus(y|u)?|pcs?|pieces?|balen\w+|balic\w+|sacek|sack\w+|kelim\w+|svazek|svazk\w+|kost(ka|ky|ek|ku)|palic\w+|hlav(a|y|u)|hlavk(a|y|u)|hlavic\w+|lahev|lahv\w+|packs?|packets?|packages?|bunch(es)?|heads?|bottles?|cubes?|jars?|kulic\w+)$/, { kind: "piece" }],
  [/^(spet\w+|hrst\w*|snit\w+|platek|platk\w+|kous\w+|kap(ka|ky|ek|ku)|stonek|stonk\w+|rapik\w*|list(y|u|ku|ky)?|kolec\w+|trosk\w+|trochu|cm|sklenic\w*|sklen\w+k\w*|pinch(es)?|handfuls?|slices?|sprigs?|dash(es)?|drops?|knobs?|sticks?|stalks?|splash|glass(es)?|lea(f|ves))$/, { kind: "vague" }],
];

function measureOf(word: string): Measure | null {
  const plain = normalizeText(word).replace(/\./g, "");
  // Zkratky "čl" a "lžič." by bez háčku splynuly s centilitrem a lžící.
  if (/^(čl|lžič)\.?$/i.test(word)) return { kind: "spoon", ml: 5 };
  return measures.find(([pattern]) => pattern.test(plain))?.[1] ?? null;
}

/** Přibližná hmotnost 1 ml. Co tu není, z objemu na gramy nepřevádíme. */
const densities: [RegExp, number | "liquid"][] = [
  [/\bsyr\b|\bsyra\b|cheese/, 0.45],
  [/\bole[jn]|mlek|smetan|slehack|\bvod[aouy]\b|\bocet|\bocta|\bvin[oa]\b|\bpiv[oa]\b|vyvar|bujon|omack|\bstav[ay]\b|dzus|\brum|sirup|\boil\b|milk|cream|water|vinegar|wine|beer|stock|broth|sauce|juice|syrup/, "liquid"],
  [/\bmedu?\b|honey/, 1.4],
  [/\bsul\b|\bsoli\b|\bsalt\b/, 1.2],
  [/mouck\S* cuk|(powdered|icing) sugar/, 0.5],
  [/cukr|sugar/, 0.85],
  [/skrob|starch|cornflour|mouk|flour/, 0.55],
  [/kaka[oa]|cocoa|strouhank|breadcrumb/, 0.45],
  [/krupic|semolina/, 0.7],
  [/\bryz|\brice\b|cock[ay]|lentil/, 0.8],
  [/vlock|\boats?\b/, 0.4],
  [/masl|butter|sadl|\blard\b/, 0.95],
  [/protlak|horcic|mustard|majonez|mayo|jogurt|yogh?urt|tvaroh|kecup|ketchup|(tomato|curry|miso) paste/, 1],
  [/orech|mandl|\bnuts?\b|almond|walnut/, 0.5],
  [/prasek do pec|kypric|baking|jedl\S* sod/, 0.9],
  [/mlet\S* paprik|skoric|\bkmin|majoran|koreni|\bpepr|oregan|tymian|cinnamon|cumin|paprika|spice|(black|ground) pepper/, 0.45],
];

const words: Record<string, number> = {
  pul: 0.5, polovina: 0.5, half: 0.5, ctvrt: 0.25, jeden: 1, jedna: 1, jedno: 1, jednu: 1, one: 1, a: 1, an: 1,
  dva: 2, dve: 2, two: 2, tri: 3, three: 3, ctyri: 4, four: 4, pet: 5, five: 5, sest: 6, six: 6,
};
const NUMBER = String.raw`(?:\d{1,4}\s+(?:a\s+|and\s+)?)?\d{1,3}\s*\/\s*[1-9]\d?|\d{1,3}(?:\s\d{3})+(?!\d)|\d{1,6}(?:[.,]\d{1,3})?`;
const START = new RegExp(String.raw`^(${NUMBER})(?:\s*(?:-|–|—|až|to|do|nebo|or)\s*(${NUMBER}))?\s*`, "iu");

function toNumber(text: string): number {
  const fraction = /^(?:(\d+)\s+(?:a\s+|and\s+)?)?(\d+)\s*\/\s*(\d+)$/i.exec(text.trim());
  if (fraction) return Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3]);
  return Number(text.replace(/\s/g, "").replace(",", "."));
}

type Lead = { value: number; rest: string; implied: boolean };
function readNumber(text: string): Lead | null {
  const times = /^(\d{1,2})\s*[x×]\s*(?=\d)/i.exec(text) ?? /^(\d{1,2}) (?=\d{2,4} ?(?:g|ml|oz) (?:can|tin|plechov|konzerv|balen|pack))/i.exec(text);
  if (times) {
    const inner = readNumber(text.slice(times[0].length));
    return inner && { ...inner, value: inner.value * Number(times[1]) };
  }
  const match = START.exec(text);
  if (match) {
    // U rozmezí bereme víc, ať to při vaření nechybí.
    const value = Math.max(toNumber(match[1]!), match[2] ? toNumber(match[2]) : 0);
    const half = /^a\s+(?:půl|pul)\s+/i.exec(text.slice(match[0].length));
    return value > 0 ? { value: value + (half ? 0.5 : 0), rest: text.slice(match[0].length + (half?.[0].length ?? 0)), implied: false } : null;
  }
  const word = /^(\p{L}+)\s+(?=\S)/u.exec(text);
  const value = word && words[normalizeText(word[1]!)];
  return value ? { value, rest: text.slice(word[0].length), implied: false } : null;
}

type Quantity = { value: number; measure: Measure | null; word: string; rest: string };
/** Množství na začátku textu, včetně "lžíce oleje" a "špetka soli" bez čísla. */
function readQuantity(text: string): Quantity | null {
  const lead = readNumber(text) ?? { value: 1, rest: text, implied: true };
  const rest = lead.rest.replace(/^\([^)]{0,60}\)\s*/, "");
  const match = /^((?:(?:polévk|káv|čaj|vrchovat|zarovnan|pln|velk|mal|heaped|level|large|small)\p{L}*\s+)?)(\p{L}+\.?)(?!\p{L})\s*(.*)$/iu.exec(rest);
  const measure = match && measureOf(match[2]!);
  if (measure && !(lead.implied && match[2]!.replace(".", "").length < 3)) {
    // "2 cloves" bez dalšího slova je hřebíček, ne jednotka.
    if (match[3] || measure.kind === "exact") return { value: lead.value, measure, word: match[2]!, rest: match[3]! };
    if (measure.kind === "spoon" || measure.kind === "piece") return { value: lead.value, measure, word: match[2]!, rest: "" };
  }
  return lead.implied ? null : { value: lead.value, measure: null, word: "", rest };
}

const extras = [
  /\s*\+\s*(?:trochu |něco |a )?(?:na|navíc|extra|more|for)(?![\p{L}]).*$/iu,
  /[\s,]+vel(?:ikosti|\.)\s+\p{L}{1,2}(?![\p{L}]).*$/iu,
  /[\s,]*(?:podle|dle)\s+(?:vlastní\s+)?(?:chuti|potřeby|libosti).*$/iu,
  /[\s,]+na\s+(?:smažení|vymazání|vymaštění|vysypání|ozdobu|ozdobení|zdobení|posypání|posyp|podsypání|polití|potření|pečení|vaření|servírování|formu|plech|pánev|vál)(?![\p{L}]).*$/iu,
  /[\s,]*\b(?:to taste|to serve|for (?:frying|garnish|serving|dusting|greasing|brushing)|optional|as needed)\b.*$/iu,
];

function cleanName(text: string): string {
  let name = text.replace(/https?:\S+/gi, " ").replace(/\([^()]{0,200}\)/g, " ").replace(/\([^)]{0,200}\)?/g, " ").replace(/\)/g, " ");
  for (const pattern of extras) name = name.replace(pattern, "");
  name = name.replace(/^[\s\-–—•*·,.:]+/, "").replace(/^(?:of|z|ze)\s+/i, "");
  const head = name.split(/,(?!\d)|;|\s[–—-]\s/)[0]!.trim();
  if (head.length > 1) name = head;
  name = name.replace(/^(?:(?:velk|větší|menší|malá|malé|malý|malých|střední|large|medium|small)\p{L}*(?:\s+(?:velk|velik)\p{L}*)?\s+)(?=\p{L})/iu, "");
  return name.replace(/\s+/g, " ").replace(/[\s.,:;–-]+$/, "").trim().slice(0, 60);
}

const staple = /\b(sul|soli|pepr|pepre|salt|pepper)\b/;
const tapWater = /^((tepl|studen|vlazn|vrouc|hork|ledov|cist)\S* )*vod[ay]$|^((warm|cold|boiling|hot|iced?|lukewarm|tap) )*water$/;

export function parseLine(raw: string): ParsedLine[] {
  const text = raw.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\s+/g, " ").replace(/^[\s\-–—•*·▢□]+/, "").trim().slice(0, 200);
  // Nadpis části receptu, například "Na těsto:".
  if (text.length < 2 || (text.endsWith(":") && !/\d/.test(text))) return [];
  const plain = text.replace(/(\d)?([¼-¾⅐-⅞])/g, (_, d: string | undefined, f: string) => `${d ? `${d} ` : ""}${f.normalize("NFKC").replace("⁄", "/")}`);

  let bare = plain;
  for (const pattern of extras) bare = bare.replace(pattern, "");
  // "Sůl, pepř a kmín" jsou tři věci, "cibule, nakrájená" jen jedna.
  const parts = bare.replace(/^(?:špetka|a pinch of|pinch of)\s+/i, "").split(/\s*,\s*|\s+(?:a|i|and|&)\s+/i).filter(Boolean);
  const isFood = (p: string) => staple.test(normalizeText(p)) || hasFoodNoun(p) || categoryFor(p) !== null;
  if (parts.length > 1 && !/\d/.test(plain) && parts.every((p) => p.split(" ").length <= 4 && isFood(p) && !readQuantity(p))) {
    return parts.map((p) => ({ name: nominative(cleanName(p)), text: p, amount: null, unit: "pcs", note: null }));
  }

  const start = plain.replace(/^(?:asi|cca\.?|zhruba|přibližně|kolem|about|approx\.?|ca\.?)\s+/i, "");
  let found = readQuantity(start);
  let label = found?.rest ?? start;
  if (!found) {
    // Některé weby píšou množství až za název: "hladká mouka 250 g".
    for (const pattern of [/^(\D{2,}?)[\s,:(–-]+(\d[^)]{0,30})\)?$/u, /^(.*[^\d\s,:(–-])[\s,:(–-]+(\d[^)]{0,30})\)?$/u]) {
      const tail = pattern.exec(bare.trim());
      const quantity = tail && readQuantity(tail[2]!.trim());
      if (!tail || !quantity || quantity.rest || !(quantity.measure || quantity.value <= 30)) continue;
      found = quantity;
      label = tail[1]!;
      break;
    }
  }
  if (found && !cleanName(label)) return [];
  const bareName = nominative(cleanName(label)) || cleanName(text) || text.slice(0, 60);
  if (tapWater.test(normalizeText(bareName))) return [];
  const base = { name: bareName, text, unit: "pcs" as Unit, note: null };
  if (!found) return [{ ...base, amount: null }];

  const { value, measure, word } = found;
  const written = (label === found.rest ? start.slice(0, start.length - found.rest.length) : start.slice(label.length)).replace(/^[\s,:(–-]+|[\s)]+$/g, "");
  const line = ((): ParsedLine => {
    if (!measure || measure.kind === "piece") return { ...base, amount: value };
    if (measure.kind === "can") return { ...base, amount: value, canned: /^(can|tin)/i.test(word) ? "can" : "plechovka" };
    if (measure.kind === "exact") {
      // "1.000 g" je tisíc, ne jeden gram.
      const thousands = measure.factor === 1 && /^[1-9]\d?\.\d{3}\s/.test(start) ? 1000 : 1;
      return { ...base, amount: value * measure.factor * thousands, unit: measure.unit };
    }
    if (measure.kind === "clove") return /cesnek|garlic/.test(normalizeText(bareName)) ? { ...base, amount: value * 5, unit: "g", note: written } : { ...base, amount: null, note: written };
    if (measure.kind === "spoon") {
      const density = densities.find(([pattern]) => pattern.test(normalizeText(bareName)))?.[1];
      if (density) return { ...base, amount: value * measure.ml * (density === "liquid" ? 1 : density), unit: density === "liquid" ? "ml" : "g", note: written };
    }
    return { ...base, amount: null, note: written };
  })();
  return [line.amount !== null && line.amount > MAX_TOTAL ? { ...line, amount: null, note: written } : line];
}

type Hints = Pick<RawLine, "category" | "allergens">;

/**
 * Řádky receptu na suroviny. Množství dělí počtem porcí, bez porcí je na celý recept.
 * `hints` od AI alergeny jen přidávají, nikdy neubírají.
 */
export function recipeToRaw(lines: string[], servings: number | null, hints: (Hints | undefined)[] = []): RawLine[] {
  const merged = new Map<string, RawLine>();
  const all = lines.flatMap((text, i) => parseLine(text).map((line) => ({ line, hint: hints[i] })));
  for (const { line, hint } of all) {
    const match = matchFood(line.name);
    let ingredient: IngredientId | null = match.type === "ingredient" ? match.id : null;
    if (line.canned && ingredient === "tomato") ingredient = "cannedTomato";
    const name = line.canned && ingredient !== "cannedTomato" ? `${line.name} (${line.canned})` : line.name;
    const info = ingredient && ingredientInfo(ingredient);
    const next: RawLine = {
      ingredient: line.canned && ingredient !== "cannedTomato" ? null : ingredient, name, text: line.text, note: line.note, unit: line.unit,
      perPerson: line.amount === null ? null : line.amount / (servings ?? 1),
      category: info?.category ?? categoryFor(name) ?? hint?.category ?? "other",
      allergens: [...new Set([...(info?.allergens ?? []), ...(hint?.allergens ?? [])])],
    };
    // Mouka na těsto i do omáčky je jeden nákup.
    const id = ingredient ?? normalizeText(name);
    const same = [...merged].find(([key, l]) => key.startsWith(`${id}|`) && (l.unit === next.unit || l.perPerson === null || next.perPerson === null));
    if (!same) {
      merged.set(`${id}|${next.unit}`, next);
      continue;
    }
    const [key, old] = same;
    const measured = old.perPerson === null ? next : old;
    merged.set(key, {
      ...measured,
      perPerson: old.perPerson === null || next.perPerson === null ? measured.perPerson : old.perPerson + next.perPerson,
      note: [old.note, next.note].filter(Boolean).join(" + ") || null,
      text: `${old.text}, ${next.text}`, allergens: [...new Set([...old.allergens, ...next.allergens])],
    });
  }
  return [...merged.values()].slice(0, MAX_LINES);
}

/** Suroviny od AI, ať už podle názvu jídla nebo z fotky. */
export function aiToRaw(i: AiDishLine): RawLine {
  const match = matchFood(i.name);
  const ingredient = match.type === "ingredient" ? match.id : null;
  const own = ingredient ? ingredientInfo(ingredient).allergens : [];
  return clovesToGrams({
    ingredient, name: i.name, perPerson: i.amount, unit: i.unit, category: i.category,
    allergens: [...new Set([...i.allergens, ...own])],
  });
}
