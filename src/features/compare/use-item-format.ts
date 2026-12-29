import { useFormatter, useTranslations } from "next-intl";
import { useMoney } from "@/components/use-money";
import { useUserData } from "@/components/user-data";
import { allergensInText, dietConflicts } from "@/lib/allergens";
import { unitPrice } from "@/lib/pricing";
import type { ProductStart } from "@/features/products/product-detail";
import { productDbs, productDbIds } from "@/lib/product-db";
import type { Candidate } from "@/lib/providers/types";
import { goalFit } from "@/lib/goals";
import { materialsOf } from "@/lib/materials";
import type { CompareItem, Goal } from "@/lib/schemas";

const databaseName = (url: string | null) => productDbs[productDbIds.find((db) => url?.includes(`.${productDbs[db].site}/`)) ?? "food"].name;

/** Hodnoty produktu tak, jak je vidí člověk. Chybějící je vždy "neuvedeno". */
export function useItemFormat() {
  const t = useTranslations();
  const format = useFormatter();
  const money = useMoney();
  const unknown = t("common.unknown");
  return {
    price: (p: CompareItem) =>
      p.price !== null ? money(p.price) : p.foreignCurrency ? t("compare.foreign", { currency: p.foreignCurrency === "?" ? unknown : p.foreignCurrency }) : unknown,
    amount: (p: CompareItem) => (p.amount ? t(`compare.amount.${p.amount.unit}`, { value: p.amount.value }) : unknown),
    unit: (p: CompareItem) => {
      const u = unitPrice(p.price, p.amount);
      return u ? t(u.per === "kg" ? "common.perKg" : "common.perL", { price: money(Math.round(u.value * 100) / 100) }) : unknown;
    },
    quality: (p: CompareItem) =>
      p.quality === null ? unknown : p.ratingCount
        ? t("compare.ratingCount", { value: p.quality, count: p.ratingCount })
        : t("compare.rating", { value: p.quality }),
    /** S cíli shoda s nimi, bez nich Nutri-Score. */
    composition: (p: CompareItem, goals: readonly Goal[] | null = null) => {
      if (!goals) return p.nutriscore ? t("compare.nutriscore", { grade: p.nutriscore.toUpperCase() }) : unknown;
      const fit = goalFit(p, goals);
      return fit === null ? unknown : t("compare.fit", { value: fit });
    },
    nutriscore: (p: CompareItem) => (p.nutriscore ? t("compare.nutriscore", { grade: p.nutriscore.toUpperCase() }) : unknown),
    materials: (p: CompareItem) => {
      const { has, claims } = materialsOf(p);
      const all = [...has.map((m) => t(`materials.name.${m}`)), ...claims.map((c) => t(`materials.claim.${c}`))];
      return all.length ? format.list(all) : unknown;
    },
    durability: (p: CompareItem) => (p.durability ? t(`compare.duration.${p.durability.unit}`, { value: p.durability.value }) : unknown),
    stock: (p: CompareItem) => (p.inStock === null ? unknown : t(p.inStock ? "compare.inStock" : "compare.soldOut")),
    warranty: (p: CompareItem) => (p.warranty === null ? unknown : t("compare.months", { value: p.warranty })),
    source: (p: Candidate) =>
      p.partner ? t("product.offers.partner", { shop: p.store ?? unknown }) :
      p.source === "manual" ? t("compare.source.manual") : p.source === "off" ? databaseName(p.url) : p.url ? new URL(p.url).hostname.replace(/^www\./, "") : unknown,
    loaded: (p: CompareItem) => format.dateTime(new Date(p.loadedAt), { dateStyle: "short", timeStyle: "short" }),
  };
}

/** Co z alergií a diet uživatele produkt porušuje. */
export function useConflicts() {
  const t = useTranslations();
  const { data: { health } } = useUserData();
  return (p: Candidate): string[] => {
    // U odkazu, feedu a ručního zadání známe jen název, i ten ale může alergen prozradit.
    if (!health) return [];
    const words = `${p.name}, ${p.ingredients ?? ""}`;
    const contains = [...new Set([...(p.allergens ?? []), ...p.traces, ...allergensInText(words)])];
    return [
      ...contains.filter((a) => health.allergies.includes(a)).map((a) => t(`allergens.${a}`)),
      ...dietConflicts(words, contains).filter((d) => health.diets.includes(d)).map((d) => t(`diets.${d}`)),
    ];
  };
}

/** Co o výrobku z databáze víme už z porovnávače, zbytek načte detail. */
export const startOf = (p: Candidate): ProductStart => ({
  code: p.key.replace(/^off-/, ""), name: p.name, brand: p.brand, allergens: p.allergens, traces: p.traces, ingredients: p.ingredients, nutriscore: p.nutriscore, facts: p.facts,
  quantity: p.amount && `${p.amount.value} ${p.amount.unit}`, photos: p.image ? [{ kind: "front", small: p.image, large: p.image }] : [],
});
