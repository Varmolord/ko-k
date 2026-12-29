"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { askForExplanation, askForProductShot, type AiProblem, type AiProductShot } from "@/lib/ai";
import { loadFromUrl, searchByName, searchSimilar } from "@/lib/providers";
import { sampleProvider } from "@/lib/providers/sample";
import type { Candidate, LoadProblem } from "@/lib/providers/types";
import { withinRate } from "@/lib/rate-limit";
import { prioritySchema, type CompareItem } from "@/lib/schemas";

const LIMIT = 20;

export type AddResult =
  | { type: "item"; item: CompareItem }
  | { type: "choices"; items: Candidate[] }
  | { type: "problem"; problem: LoadProblem | "busy" | "searchDown" };

/** Odkaz rovnou načte, u názvu vrátí kandidáty k potvrzení. */
export async function addProduct(input: unknown): Promise<AddResult> {
  const text = z.string().trim().min(2).max(2000).safeParse(input);
  if (!text.success) return { type: "problem", problem: "invalid" };
  if (!(await withinRate("compare", LIMIT))) return { type: "problem", problem: "busy" };
  if (/^(https?:\/\/|www\.)/i.test(text.data)) {
    const result = await loadFromUrl(text.data.replace(/^www\./i, "https://www."));
    return result.ok ? { type: "item", item: result.item } : { type: "problem", problem: result.problem };
  }
  const items = await searchByName(text.data.slice(0, 120));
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

export async function findSimilar(category: unknown): Promise<Candidate[] | null> {
  const parsed = z.string().max(80).safeParse(category);
  if (!parsed.success || !(await withinRate("similar", LIMIT))) return null;
  return searchSimilar(parsed.data);
}

export async function loadSample(set: unknown): Promise<CompareItem[]> {
  return (await sampleProvider.search?.(z.enum(["oat", "headphones"]).parse(set))) ?? [];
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
