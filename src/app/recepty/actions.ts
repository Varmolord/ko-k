"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { askForRecipe, askForRecipePhoto, type AiProblem } from "@/lib/ai";
import { recipeToRaw } from "@/lib/ingredient-lines";
import { withinRate } from "@/lib/rate-limit";
import { NOTE_MAX } from "@/lib/recipe-book";
import { recipeFromText } from "@/lib/recipe-text";
import type { RawLine } from "@/lib/recipes";

export type ReadRecipe = { name: string; servings: number | null; raw: RawLine[]; note: string | null; ai: "dish" | "photo" | "text" | null };
export type ReadProblem = AiProblem | "busy" | "noRecipe";
type Answer = { ok: true; recipe: ReadRecipe } | { ok: false; reason: ReadProblem };

/** Recept z vloženého textu. Přehledný text přečte kód, na ostatní se zeptáme AI. */
export async function readRecipeText(input: unknown): Promise<Answer> {
  const text = z.string().trim().min(10).max(12_000).safeParse(input);
  if (!text.success) return { ok: false, reason: "noRecipe" };
  if (!(await withinRate("recipe-text", 20))) return { ok: false, reason: "busy" };
  const found = recipeFromText(text.data);
  const own = found && recipeToRaw(found.lines, found.servings);
  if (found && own && own.length >= 2) return { ok: true, recipe: { name: found.name, servings: found.servings, raw: own, note: found.note?.slice(0, NOTE_MAX) ?? null, ai: null } };
  const answer = await askForRecipe(text.data.slice(0, 9000));
  if (!answer.ok) return answer;
  const { isRecipe, name, servings, ingredients } = answer.output;
  const raw = isRecipe ? recipeToRaw(ingredients.map((i) => i.text), servings, ingredients) : [];
  // Celý text zůstane jako poznámka, postup by se jinak ztratil.
  return raw.length ? { ok: true, recipe: { name, servings, raw, note: text.data.slice(0, NOTE_MAX), ai: "text" } } : { ok: false, reason: "noRecipe" };
}

/** JPEG zmenšený v prohlížeči. Nikam se neukládá, jen projde do AI. */
const photo = z.base64().min(100).max(2_800_000).startsWith("/9j/");

export async function readRecipePhoto(input: unknown): Promise<Answer> {
  const image = photo.safeParse(input);
  if (!image.success) return { ok: false, reason: "noRecipe" };
  const answer = await askForRecipePhoto(image.data, (await getLocale()) === "en" ? "en" : "cs");
  if (!answer.ok) return answer;
  if (!answer.output) return { ok: false, reason: "noRecipe" };
  const { kind, name, servings, ingredients, steps } = answer.output;
  const raw = recipeToRaw(ingredients.map((i) => i.text), servings, ingredients);
  return raw.length ? { ok: true, recipe: { name, servings, raw, note: steps, ai: kind === "dish" ? "photo" : "text" } } : { ok: false, reason: "noRecipe" };
}
