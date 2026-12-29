"use server";

import { catalog } from "@/lib/catalog";
import { productByCode, type OffProduct } from "@/lib/open-food-facts";
import { withinRate } from "@/lib/rate-limit";

export type CodeResult = { ok: true; product: OffProduct } | { ok: false; reason: "unknown" | "failed" | "busy" };

/** Najde výrobek podle čárového kódu v Open Food Facts a sesterských databázích. */
export async function findByCode(input: unknown): Promise<CodeResult> {
  if (typeof input !== "string" || !/^\d{8,14}$/.test(input)) return { ok: false, reason: "unknown" };
  if (!(await withinRate("code", 20))) return { ok: false, reason: "busy" };
  // Když živá databáze neodpoví, stačí údaje z katalogu.
  const live = await productByCode(input);
  const product = live ?? catalog()?.byCode(input);
  return product ? { ok: true, product } : { ok: false, reason: live === null ? "failed" : "unknown" };
}
