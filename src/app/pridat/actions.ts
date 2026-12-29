"use server";

import { productByCode, type OffProduct } from "@/lib/open-food-facts";
import { withinRate } from "@/lib/rate-limit";

export type CodeResult = { ok: true; product: OffProduct } | { ok: false; reason: "unknown" | "failed" | "busy" };

/** Najde výrobek podle čárového kódu v Open Food Facts a sesterských databázích. */
export async function findByCode(input: unknown): Promise<CodeResult> {
  if (typeof input !== "string" || !/^\d{8,14}$/.test(input)) return { ok: false, reason: "unknown" };
  if (!(await withinRate("code", 20))) return { ok: false, reason: "busy" };
  const product = await productByCode(input);
  return product ? { ok: true, product } : { ok: false, reason: product === null ? "failed" : "unknown" };
}
