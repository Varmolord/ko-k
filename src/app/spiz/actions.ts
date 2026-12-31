"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { askForExpiry, askForPantry, askForRescue, type AiProblem, type AiRescue } from "@/lib/ai";
import { todayInPrague } from "@/lib/dates";
import type { FoundFood, PantryItem } from "@/lib/pantry";

export type PantryProblem = AiProblem | "nothing";
/** JPEG zmenšený v prohlížeči. Nikam se neukládá, jen projde do AI. */
const photo = z.base64().min(100).max(2_800_000).startsWith("/9j/");

export async function readPantry(input: unknown): Promise<{ ok: true; items: FoundFood[] } | { ok: false; reason: PantryProblem }> {
  const image = photo.safeParse(input);
  if (!image.success) return { ok: false, reason: "nothing" };
  const answer = await askForPantry(image.data, todayInPrague(), (await getLocale()) === "en" ? "en" : "cs");
  if (!answer.ok) return answer;
  return answer.output.length ? { ok: true, items: answer.output } : { ok: false, reason: "nothing" };
}

const names = z.array(z.string().trim().min(1).max(80));

/** Recepty na to, co brzy projde. */
export async function suggestRescue(input: unknown): Promise<{ ok: true; dishes: AiRescue[] } | { ok: false; reason: PantryProblem }> {
  const parsed = z.object({ urgent: names.min(1).max(8), others: names.max(40) }).safeParse(input);
  if (!parsed.success) return { ok: false, reason: "failed" };
  const answer = await askForRescue(parsed.data.urgent, parsed.data.others, (await getLocale()) === "en" ? "en" : "cs");
  if (!answer.ok) return answer;
  return answer.output.length ? { ok: true, dishes: answer.output } : { ok: false, reason: "nothing" };
}

/** Datum z fotky jednoho obalu. */
export async function readExpiry(input: unknown): Promise<{ ok: true; expires: string; dateKind: PantryItem["dateKind"] } | { ok: false; reason: PantryProblem }> {
  const image = photo.safeParse(input);
  if (!image.success) return { ok: false, reason: "nothing" };
  const answer = await askForExpiry(image.data, todayInPrague());
  if (!answer.ok) return answer;
  return answer.output ? { ok: true, ...answer.output } : { ok: false, reason: "nothing" };
}
