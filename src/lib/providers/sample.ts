import "server-only";
import { getTranslations } from "next-intl/server";
import { sampleComparisons } from "@/data/samples";
import { emptyItem } from "../compare-item";
import type { CompareItem } from "../schemas";
import type { ProductProvider } from "./types";

/** Smyšlené produkty na vyzkoušení. Vrací je jen na výslovné přání, do běžného hledání nepatří. */
export const sampleProvider: ProductProvider = {
  id: "sample",
  async search(query) {
    const set = sampleComparisons.find((s) => s.id === query);
    if (!set) return [];
    const t = await getTranslations("samples.compared");
    const now = new Date().toISOString();
    return set.products.map((p): CompareItem => ({
      ...emptyItem(`sample-${p.id}`, t(p.id), now),
      source: "sample", price: p.price, amount: p.amount, quality: p.quality, warranty: p.warranty,
      durability: p.durability === null ? null : { value: p.durability, unit: set.durabilityUnit },
    }));
  },
};
