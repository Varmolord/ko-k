"use server";

import { z } from "zod";
import { askForReceipt, type AiProblem } from "@/lib/ai";
import { describeError } from "@/lib/api-request";
import { catalog, type CatalogProduct } from "@/lib/catalog";
import { todayInPrague } from "@/lib/dates";
import { withinRate } from "@/lib/rate-limit";
import type { Receipt, ReceiptLine } from "@/lib/receipt";
import { savePrices, shareSchema } from "@/lib/shared-prices";
import { getSession } from "@/lib/supabase/server";

export type ReadLine = ReceiptLine & {
  /** Výrobky z katalogu, které to můžou být. */
  options: CatalogProduct[];
  /** První z nich sedí tak dobře, že ho jde předvybrat. */
  sure: boolean;
};
export type ReadReceipt = Omit<Receipt, "lines"> & { lines: ReadLine[] };
export type ReceiptProblem = AiProblem | "noReceipt";

/** JPEG zmenšený v prohlížeči. Nikam se neukládá, jen projde do AI. */
const photo = z.base64().min(100).max(2_800_000).startsWith("/9j/");

export async function readReceipt(input: unknown): Promise<{ ok: true; receipt: ReadReceipt } | { ok: false; reason: ReceiptProblem }> {
  const image = photo.safeParse(input);
  if (!image.success) return { ok: false, reason: "noReceipt" };
  const answer = await askForReceipt(image.data, todayInPrague());
  if (!answer.ok) return answer;
  if (!answer.output) return { ok: false, reason: "noReceipt" };
  const { lines, store, ...rest } = answer.output;
  const known = catalog();
  return {
    ok: true,
    receipt: {
      ...rest, store,
      lines: lines.map((line) => {
        // Vážené zboží nemá v katalogu pevné balení.
        const { products, sure } = line.weighed || !known ? { products: [], sure: false } : known.forReceipt(line.name, store);
        return { ...line, options: products, sure };
      }),
    },
  };
}

/** Nasdílí ceny potvrzených výrobků ostatním. null = nepovedlo se. */
export async function sharePrices(input: unknown): Promise<number | null> {
  const parsed = shareSchema.safeParse(input);
  const session = await getSession();
  if (!parsed.success || !session || !(await withinRate("sdilet-ceny", 20))) return null;
  try {
    return await savePrices(session, parsed.data);
  } catch (error) {
    console.error("Ceny nejde sdílet:", describeError(error));
    return null;
  }
}
