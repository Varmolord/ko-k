"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { askForExplanation, askForProductShot, type AiProblem, type AiProductShot } from "@/lib/ai";
import { catalog } from "@/lib/catalog";
import { foodGoals, type FoodGoal } from "@/lib/goals";
import { productByCode } from "@/lib/open-food-facts";
import { toItem } from "@/lib/providers/open-food-facts";
import { loadFromUrl, searchByName, searchSimilar } from "@/lib/providers";
import type { Candidate, LoadProblem } from "@/lib/providers/types";
import { withinRate } from "@/lib/rate-limit";
import { prioritySchema, type CompareItem } from "@/lib/schemas";

const LIMIT = 20;

export type AddResult =
  | { type: "item"; item: CompareItem }
  | { type: "choices"; items: Candidate[] }
  | { type: "problem"; problem: LoadProblem | "busy" | "searchDown" };

/** Odkaz rovnou načte, u názvu vrátí kandidáty k potvrzení. */
export async function addProduct(input: unknown, goals?: unknown): Promise<AddResult> {
  const text = z.string().trim().min(2).max(2000).safeParse(input);
  if (!text.success) return { type: "problem", problem: "invalid" };
  if (!(await withinRate("compare", LIMIT))) return { type: "problem", problem: "busy" };
  if (/^(https?:\/\/|www\.)/i.test(text.data)) {
    const result = await loadFromUrl(text.data.replace(/^www\./i, "https://www."));
    return result.ok ? { type: "item", item: result.item } : { type: "problem", problem: result.problem };
  }
  // Katalog zná živiny a odpoví hned. Živá databáze dovolí jen pár hledání za minutu, ptáme se jí, až když nestačí.
  const own = (catalog()?.search(text.data.slice(0, 80), 12, 0, goalsOf(goals)) ?? []).map(toItem);
  const other = await searchByName(text.data.slice(0, 120), own.length >= 4);
  const items = own.length ? [...own, ...(other ?? []).filter((o) => !own.some((i) => i.key === o.key))].slice(0, 16) : other;
  return items ? { type: "choices", items } : { type: "problem", problem: "searchDown" };
}

/** JPEG zmenšený v prohlížeči. Nikam se neukládá, jen projde do AI. */
const photo = z.base64().min(100).max(2_800_000).startsWith("/9j/");

/** Údaje ze snímku stránky pro obchody, které načtení odkazu odmítnou. Uživatel je před přidáním zkontroluje. */
export async function readProductShot(input: unknown): Promise<{ ok: true; shot: AiProductShot } | { ok: false; reason: AiProblem | "nothing" }> {
  const image = photo.safeParse(input);
  if (!image.success) return { ok: false, reason: "nothing" };
  const result = await askForProductShot(image.data);
  if (!result.ok) return result;
  return result.output ? { ok: true, shot: result.output } : { ok: false, reason: "nothing" };
}

const goalsOf = (input: unknown) => z.array(z.string()).max(9).catch([]).parse(input ?? []).filter((g) => (foodGoals as readonly string[]).includes(g)) as FoodGoal[];

/** Složení, živiny a alergeny výrobku vybraného do porovnání. Hledání je celé nevrací. */
export async function foodDetails(input: unknown): Promise<Pick<CompareItem, "facts" | "ingredients" | "allergens" | "traces" | "nutriscore" | "category"> | null> {
  const code = z.string().regex(/^off-\d{4,14}$/).safeParse(input).data?.slice(4);
  if (!code || !(await withinRate("compare-detail", 40))) return null;
  const known = catalog()?.byCode(code);
  const detail = await productByCode(code);
  if (!detail) return known ? { facts: known.facts, ingredients: null, allergens: known.allergens, traces: known.traces, nutriscore: known.nutriscore, category: null } : null;
  return {
    facts: detail.facts ?? known?.facts ?? null, ingredients: detail.ingredients, allergens: detail.allergens ?? known?.allergens ?? null,
    traces: [...new Set([...detail.traces, ...(known?.traces ?? [])])], nutriscore: detail.nutriscore ?? known?.nutriscore ?? null, category: detail.category,
  };
}

/** Stejný druh zboží z katalogu, napřed to, co lépe sedí k cílům. Co v něm není, hledá živá databáze podle kategorie. */
export async function findSimilar(category: unknown, key?: unknown, goals?: unknown): Promise<Candidate[] | null> {
  const parsed = z.string().max(80).safeParse(category ?? "");
  if (!parsed.success || !(await withinRate("similar", LIMIT))) return null;
  const code = z.string().regex(/^off-\d{4,14}$/).safeParse(key).data?.slice(4);
  const own = code ? catalog()?.similar(code, 24, goalsOf(goals)) : null;
  if (own?.length) return own.map(toItem);
  if (!parsed.data) return [];
  return searchSimilar(parsed.data);
}

const value = z.union([z.string().max(120), z.number()]).nullable();
const factsSchema = z.object({
  priorities: z.array(prioritySchema).max(5),
  notCounted: z.array(prioritySchema).max(5),
  winner: z.array(z.string().max(120)).max(5),
  products: z.array(z.record(z.string().max(30), value)).min(2).max(5),
});
export type ExplanationFacts = z.infer<typeof factsSchema>;

export async function explain(input: unknown): Promise<{ ok: true; text: string } | { ok: false; reason: AiProblem }> {
  const facts = factsSchema.safeParse(input);
  if (!facts.success) return { ok: false, reason: "failed" };
  const result = await askForExplanation(facts.data, (await getLocale()) === "en" ? "en" : "cs");
  return result.ok ? { ok: true, text: result.output } : result;
}
