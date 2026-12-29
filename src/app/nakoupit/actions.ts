"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { askForDish, askForIdeas, askForPhoto, askForRecipe, type AiDish, type AiIdeas, type AiProblem } from "@/lib/ai";
import { searchProducts, type OffProduct } from "@/lib/open-food-facts";
import { looksLikeRecipe } from "@/lib/find-link";
import { aiToRaw, recipeToRaw } from "@/lib/ingredient-lines";
import { loadPage, type PageProblem } from "@/lib/load-page";
import { parseProductPage } from "@/lib/product-page";
import { withinRate } from "@/lib/rate-limit";
import { pageText, parseRecipePage } from "@/lib/recipe-page";
import type { RawLine } from "@/lib/recipes";
import { parsePublicUrl } from "@/lib/safe-fetch";
import { profileSchema } from "@/lib/schemas";

const query = z.string().trim().min(2).max(120);
type Failure = { ok: false; reason: AiProblem | "notFood" };

const language = async () => ((await getLocale()) === "en" ? "en" : "cs");

export async function suggestDish(input: unknown): Promise<{ ok: true; dish: AiDish } | Failure> {
  const text = query.safeParse(input);
  if (!text.success) return { ok: false, reason: "notFood" };
  const result = await askForDish(text.data, await language());
  if (!result.ok) return result;
  return result.output.isFood && result.output.ingredients.length
    ? { ok: true, dish: result.output }
    : { ok: false, reason: "notFood" };
}

export async function suggestIdeas(input: unknown, profileInput: unknown): Promise<{ ok: true; items: AiIdeas["items"] } | Failure> {
  const text = query.safeParse(input);
  const profile = profileSchema.safeParse(profileInput);
  if (!text.success || !profile.success) return { ok: false, reason: "notFood" };
  const result = await askForIdeas(text.data, profile.data, await language());
  if (!result.ok) return result;
  return result.output.isFood && result.output.items.length
    ? { ok: true, items: result.output.items }
    : { ok: false, reason: "notFood" };
}

export async function findProducts(input: unknown): Promise<OffProduct[] | null> {
  const text = query.safeParse(input);
  if (!text.success) return [];
  return (await withinRate("products", 20)) ? searchProducts(text.data) : null;
}

const link = z.string().trim().max(2000);
async function openLink(input: unknown): ReturnType<typeof loadPage> {
  const text = link.safeParse(input);
  try {
    return await loadPage(parsePublicUrl(text.data ?? ""));
  } catch {
    return { ok: false, problem: "invalid" };
  }
}

export type LinkRecipe = { name: string; servings: number | null; raw: RawLine[]; url: string; host: string; fromAi: boolean; foreign: boolean };
export type LinkProblem = PageProblem | "busy" | "product" | "noRecipe" | AiProblem;

/** Suroviny z receptu na webu. Nejdřív strukturovaná data, bez nich přečte text stránky AI. Nic se neukládá. */
export async function loadRecipe(input: unknown): Promise<{ ok: true; recipe: LinkRecipe } | { ok: false; reason: LinkProblem }> {
  if (!(await withinRate("recipe", 10))) return { ok: false, reason: "busy" };
  const loaded = await openLink(input);
  if (!loaded.ok) return { ok: false, reason: loaded.problem };
  const { url, body } = loaded.page;
  const source = { url: url.href, host: url.hostname.replace(/^www\./, "") };

  const found = parseRecipePage(body);
  if (found) {
    const raw = recipeToRaw(found.lines, found.servings);
    if (raw.length) return { ok: true, recipe: { ...source, name: found.name || source.host, servings: found.servings, raw, fromAi: false, foreign: found.foreign } };
  }
  // Produkt z obchodu nemá smysl posílat do AI, patří do porovnávače.
  if (!looksLikeRecipe(url.href) && parseProductPage(body)) return { ok: false, reason: "product" };
  const { title, text, foreign } = pageText(body);
  if (text.length < 40) return { ok: false, reason: "noRecipe" };
  const answer = await askForRecipe(text);
  if (!answer.ok) return answer;
  const { isRecipe, name, servings, ingredients } = answer.output;
  const raw = isRecipe ? recipeToRaw(ingredients.map((i) => i.text), servings, ingredients) : [];
  return raw.length ? { ok: true, recipe: { ...source, name: name || title || source.host, servings, raw, fromAi: true, foreign } } : { ok: false, reason: "noRecipe" };
}

export type LinkKind = "recipe" | "product" | "unknown";

/** Pozná, co uživatel do aplikace poslal přes Sdílet. AI se tu nevolá. */
export async function sortLink(input: unknown): Promise<LinkKind> {
  const hint = typeof input === "string" && looksLikeRecipe(input) ? "recipe" : "unknown";
  if (!(await withinRate("sort", 20))) return hint;
  const loaded = await openLink(input);
  if (!loaded.ok) return hint;
  if (parseRecipePage(loaded.page.body)) return "recipe";
  if (hint === "recipe") return hint;
  return parseProductPage(loaded.page.body) ? "product" : "unknown";
}

/** JPEG zmenšený v prohlížeči. Nikam se neukládá, jen projde do AI. */
const photo = z.base64().min(100).max(2_800_000).startsWith("/9j/");
export type PhotoPlan = { kind: "dish" | "list" | "products"; dish: string; raw: RawLine[] };
export type PhotoProblem = AiProblem | "nothing";

export async function readPhoto(input: unknown): Promise<{ ok: true; plan: PhotoPlan } | { ok: false; reason: PhotoProblem }> {
  const image = photo.safeParse(input);
  if (!image.success) return { ok: false, reason: "nothing" };
  const result = await askForPhoto(image.data, await language());
  if (!result.ok) return result;
  const { kind, dish, items } = result.output;
  return kind !== "nothing" && items.length ? { ok: true, plan: { kind, dish, raw: items.map(aiToRaw) } } : { ok: false, reason: "nothing" };
}
