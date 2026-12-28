"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { askForDish, askForIdeas, type AiDish, type AiIdeas, type AiProblem } from "@/lib/ai";
import { searchProducts, type OffProduct } from "@/lib/open-food-facts";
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
  return text.success ? searchProducts(text.data) : [];
}
