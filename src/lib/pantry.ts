import { z } from "zod";
import { categoryFor } from "./art";
import { addDays, daysBetween } from "./dates";
import { ingredientInfo, matchFood, type IngredientId } from "./foods";
import type { RawLine, ShoppingLine, Unit } from "./recipes";
import { categorySchema, type Category } from "./schemas";
import { normalizeText } from "./text";
import { matchScore, wordsOf } from "./word-match";

export const MAX_PANTRY = 500;
export const places = ["fridge", "pantry", "freezer"] as const;
export type Place = (typeof places)[number];

export const pantryItemSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  category: categorySchema,
  /** Kolik toho zbývá celkem. null = nevíme. */
  amount: z.number().positive().max(100_000).nullable(),
  unit: z.enum(["g", "ml", "pcs"]),
  expires: z.iso.date().nullable(),
  /** "Spotřebujte do" je kvůli bezpečnosti, "minimální trvanlivost do" jen kvůli kvalitě. */
  dateKind: z.enum(["use", "best"]).nullable(),
  place: z.enum(places),
  image: z.url({ protocol: /^https$/ }).max(500).nullable(),
  addedAt: z.iso.datetime(),
});
export type PantryItem = z.infer<typeof pantryItemSchema>;

/** Napřed to, co projde nejdřív. Bez data až na konec. */
export const byExpiry = (a: PantryItem, b: PantryItem) => (a.expires ?? "9999").localeCompare(b.expires ?? "9999") || a.name.localeCompare(b.name, "cs");

export type Freshness = "past" | "soon" | "ok" | "unknown";
/** Datum spotřeby hlásíme 3 dny dopředu, trvanlivost týden. Neznámý druh data bereme jako ten přísnější. */
export function freshness(item: Pick<PantryItem, "expires" | "dateKind">, today: string): Freshness {
  if (!item.expires) return "unknown";
  const left = daysBetween(today, item.expires);
  return left < 0 ? "past" : left <= (item.dateKind === "best" ? 7 : 3) ? "soon" : "ok";
}
/** Po datu spotřeby se s jídlem dál nepočítá. Po datu trvanlivosti ještě může být v pořádku. */
export const usable = (item: Pick<PantryItem, "expires" | "dateKind">, today: string) => freshness(item, today) !== "past" || item.dateKind === "best";

const real = (year: number, month: number, day: number) => {
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return z.iso.date().safeParse(iso).success ? iso : null;
};
const century = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));

/** Datum z obalu: "31.12.26", "31 12 2026", "12/2026" (platí do konce měsíce) nebo "31.12." Nejasné nebo nesmyslné = null. */
export function parseExpiry(text: string, today: string): string | null {
  const sep = String.raw`\s*[./\-\s]\s*`;
  const find = (pattern: string) => new RegExp(String.raw`(?<!\d)${pattern}(?!\d)`).exec(text);
  const sane = (iso: string | null) => (iso && iso >= addDays(today, -1100) && iso <= addDays(today, 3700) ? iso : null);
  const lastDay = (year: number, month: number) => (month >= 1 && month <= 12 ? addDays(month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`, -1) : null);

  const iso = find(String.raw`(20\d\d)-(\d\d)-(\d\d)`);
  if (iso) return sane(real(Number(iso[1]), Number(iso[2]), Number(iso[3])));
  const full = find(String.raw`(\d{1,2})${sep}(\d{1,2})${sep}(\d{4}|\d\d)`);
  if (full) return sane(real(century(full[3]!), Number(full[2]), Number(full[1])));
  const month = find(String.raw`(\d{1,2})${sep}(\d{4})`);
  if (month) return sane(lastDay(Number(month[2]), Number(month[1])));
  const pair = find(String.raw`(\d{1,2})\s*[./]\s*(\d{1,2})`);
  if (!pair) return null;
  const [a, b] = [Number(pair[1]), Number(pair[2])];
  // "12/26" není den a měsíc, ale měsíc a rok.
  if (b > 12) return sane(lastDay(2000 + b, a));
  const year = Number(today.slice(0, 4));
  return [year - 1, year, year + 1].map((y) => real(y, b, a)).find((d) => d !== null && Math.abs(daysBetween(today, d)) <= 183) ?? null;
}

export const placeFor = (category: Category): Place => (category === "dairy" || category === "produce" ? "fridge" : "pantry");

/** Co z fotky přečetla AI. Meze hlídá až `cleanPantry`. */
export const aiPantrySchema = z.object({
  items: z.array(z.object({
    name: z.string(), brand: z.string().nullable(), count: z.number(),
    packageAmount: z.number().nullable(), unit: z.enum(["g", "ml"]).nullable(),
    dateText: z.string().nullable(), dateKind: z.enum(["use", "best"]).nullable(),
    place: z.enum(places), category: categorySchema,
  })),
});
/** Věc před uložením, bez toho, co přidělí zařízení. */
export type FoundFood = Omit<PantryItem, "id" | "addedAt">;

const clean = (s: string | null, max: number) => (s ?? "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Datum počítá kód z opsaného textu, AI ho jen přepíše. Množství, které na obalu není vidět, zůstane v kusech. */
export function cleanPantry(ai: z.infer<typeof aiPantrySchema>, today: string): FoundFood[] {
  return ai.items.slice(0, 40).flatMap((i): FoundFood[] => {
    const name = clean([i.name, i.brand].filter((x) => x?.trim()).join(", "), 80);
    if (!name) return [];
    const count = Number.isInteger(i.count) && i.count >= 1 && i.count <= 99 ? i.count : 1;
    const each = i.unit && i.packageAmount !== null && i.packageAmount > 0 && i.packageAmount <= 20_000 ? i.packageAmount : null;
    const category = categoryFor(i.name) ?? i.category;
    const expires = i.dateText ? parseExpiry(i.dateText, today) : null;
    return [{
      name: name[0]!.toUpperCase() + name.slice(1), category, amount: each ? Math.round(each * count * 10) / 10 : count, unit: each ? i.unit! : "pcs",
      expires, dateKind: expires ? i.dateKind : null, place: i.place, image: null,
    }];
  });
}

/** "4 x 125 g", "0,5 l" nebo "10 ks" z obalu. */
export function packSize(text: string | null): { amount: number; unit: Unit } | null {
  const [, times, value, unit] = /(?:(\d{1,2})\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|dl|l|ks)(?![\p{L}\p{N}])/iu.exec(text ?? "") ?? [];
  if (!value || !unit) return null;
  const [factor, base] = ({ kg: [1000, "g"], g: [1, "g"], ml: [1, "ml"], cl: [10, "ml"], dl: [100, "ml"], l: [1000, "ml"], ks: [1, "pcs"] } as const)[unit.toLowerCase() as "g"];
  const amount = Math.round(Number(times ?? 1) * Number(value.replace(",", ".")) * factor * 10) / 10;
  return amount > 0 && amount <= 100_000 ? { amount, unit: base } : null;
}

export const editUnits = ["g", "kg", "ml", "l", "pcs"] as const;
export type EditUnit = (typeof editUnits)[number];
/** Kilogramy a litry se jen lépe píšou, ukládá se v gramech a mililitrech. undefined = nejde přečíst. */
export function readAmount(text: string, unit: EditUnit): { amount: number | null; unit: Unit } | undefined {
  const base = unit === "kg" ? "g" : unit === "l" ? "ml" : unit;
  if (!text.trim()) return { amount: null, unit: base };
  const n = /^\d{1,6}([.,]\d{1,3})?$/.test(text.trim()) ? Number(text.trim().replace(",", ".")) : Number.NaN;
  const amount = Math.round(n * (unit === "kg" || unit === "l" ? 1000 : 1) * 10) / 10;
  return amount > 0 && amount <= 100_000 ? { amount, unit: base } : undefined;
}

/** Slova, která na surovině nic nemění: polotučné mléko je mléko, kokosové už ne. */
const plain = /^(polotucn|plnotucn|nizkotucn|odtucnen|trvanliv|cerstv|hladk|polohrub|hrub|psenic|bio|farmarsk|kvalitn|dlouhozrnn|kulatozrnn|loupan|velk|mal[eyai]|ceske?|cesk[ay]|domaci|kuchynsk|slepici|z|ze|a|m|l|xl|ks|kg|g|ml)|^\d/;
/** Která surovina ze slovníku to je. `sure` = název o ničem jiném nemluví. */
function foodIn(name: string): { id: IngredientId; sure: boolean } | null {
  // Za čárkou bývá značka.
  const main = name.split(",")[0]!;
  const whole = matchFood(main);
  if (whole.type === "ingredient") return { id: whole.id, sure: true };
  const words = wordsOf(main);
  for (const word of words) {
    const match = matchFood(word);
    if (match.type === "ingredient") return { id: match.id, sure: words.every((w) => w === word || plain.test(w)) };
  }
  return null;
}

type Wanted = Pick<RawLine, "ingredient" | "name">;
/** Co z domácích zásob na surovinu sedí. `sure: false` je jen tip, na kterém se nic nepočítá. */
export function atHome(line: Wanted, items: PantryItem[], today: string): { item: PantryItem; sure: boolean }[] {
  const wanted = line.ingredient ? { id: line.ingredient, sure: true } : foodIn(line.name);
  const words = wordsOf(line.name.split(",")[0]!);
  return items.filter((i) => usable(i, today)).flatMap((item) => {
    const own = normalizeText(item.name.split(",")[0]!);
    if (own === normalizeText(line.name.split(",")[0]!)) return [{ item, sure: true }];
    const food = foodIn(item.name);
    if (food && wanted && food.id === wanted.id) return [{ item, sure: food.sure && wanted.sure }];
    return !wanted && words.length > 0 && words[0]!.length > 3 && matchScore(words, wordsOf(own)) > 0 ? [{ item, sure: false }] : [];
  }).sort((a, b) => Number(b.sure) - Number(a.sure) || byExpiry(a.item, b.item));
}

export type Stock = {
  items: PantryItem[]; sure: boolean;
  /** Kolik toho doma je ve stejné jednotce. null = nejde sečíst. */
  have: number | null;
  /** Kolik zbývá koupit. null = doma je to, ale množství neznáme. */
  missing: number | null;
};
export function stockFor(line: Wanted & Pick<ShoppingLine, "need" | "unit">, items: PantryItem[], today: string): Stock | null {
  const found = atHome(line, items, today);
  if (!found.length) return null;
  const sure = found.filter((f) => f.sure).map((f) => f.item);
  const same = sure.filter((i) => i.unit === line.unit && i.amount !== null);
  const have = same.length ? same.reduce((sum, i) => sum + i.amount!, 0) : null;
  return { items: sure.length ? sure : found.map((f) => f.item), sure: sure.length > 0, have, missing: have === null || line.need === null ? null : Math.max(0, line.need - have) };
}

/** Odečte uvařené. Bere napřed to, co projde nejdřív, a jen kde sedí surovina i jednotka. */
export function takeFrom(lines: (Wanted & Pick<ShoppingLine, "need" | "unit">)[], items: PantryItem[], today: string): { save: PantryItem[]; remove: PantryItem[] } {
  const left = new Map(items.map((i) => [i.id, i.amount]));
  for (const line of lines) {
    let need = line.need ?? 0;
    for (const { item, sure } of atHome(line, items, today)) {
      const have = left.get(item.id) ?? 0;
      if (!sure || item.unit !== line.unit || have <= 0 || need <= 0) continue;
      const taken = Math.min(have, need);
      need -= taken;
      left.set(item.id, Math.round((have - taken) * 10) / 10);
    }
  }
  const changed = items.filter((i) => left.get(i.id) !== i.amount);
  return { save: changed.filter((i) => left.get(i.id)! > 0).map((i) => ({ ...i, amount: left.get(i.id)! })), remove: changed.filter((i) => !left.get(i.id)) };
}

/** Koření a špetky neřešíme, kvůli nim se vařit nepřestává. */
const minor = (l: RawLine) => (l.ingredient ? ingredientInfo(l.ingredient).category : l.category) === "pantry" && l.perPerson !== null && (l.unit === "pcs" ? l.perPerson <= 1 : l.perPerson <= 10);

/** Jak dlouho dopředu se podle data vybírá, co uvařit. */
const RESCUE_DAYS = 10;
/** Co je potřeba sníst, od nejkratšího data. Po datu spotřeby už do jídla nic nedáváme. */
export const toRescue = (items: PantryItem[], today: string): PantryItem[] =>
  items.filter((i) => i.expires !== null && usable(i, today) && daysBetween(today, i.expires) <= RESCUE_DAYS).sort(byExpiry);

export type Cookable<T> = {
  dish: T; have: number; total: number;
  /** Co brzy projde a tady se využije, od nejkratšího data. */
  rescues: PantryItem[];
};
/**
 * Co uvařit a v jakém pořadí. Napřed jídla na to, co projde nejdřív: každé další řeší suroviny, které zatím žádné nevyužilo.
 * Kvůli záchraně stačí mít doma třetinu surovin, jinak polovinu.
 */
export function cookable<T extends { raw: RawLine[] }>(dishes: T[], items: PantryItem[], today: string): Cookable<T>[] {
  const urgent = toRescue(items, today);
  const all = dishes.flatMap((dish): Cookable<T>[] => {
    const main = dish.raw.filter((l) => !minor(l));
    const found = main.map((l) => atHome(l, items, today).filter((f) => f.sure).map((f) => f.item));
    const have = found.filter((f) => f.length).length;
    const used = new Set(found.flat());
    const rescues = urgent.filter((i) => used.has(i));
    return have >= 1 && (rescues.length ? have * 3 >= main.length : have >= 2 && have * 2 >= main.length) ? [{ dish, have, total: main.length, rescues }] : [];
  });
  /** Dnešní datum váží nejvíc, s každým dnem méně. */
  const weight = (i: PantryItem) => 1 / (1 + Math.max(0, daysBetween(today, i.expires!)));
  const planned: Cookable<T>[] = [];
  const covered = new Set<PantryItem>();
  const gain = (c: Cookable<T>) => c.rescues.filter((i) => !covered.has(i)).reduce((sum, i) => sum + weight(i), 0);
  let rest = all;
  while (rest.length) {
    const best = rest.reduce((a, b) => (gain(b) - gain(a) || b.have / b.total - a.have / a.total || b.have - a.have) > 0 ? b : a);
    planned.push(best);
    for (const i of best.rescues) covered.add(i);
    rest = rest.filter((c) => c !== best);
  }
  return planned;
}
