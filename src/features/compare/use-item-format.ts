import { useFormatter, useTranslations } from "next-intl";
import { useMoney } from "@/components/use-money";
import { useUserData } from "@/components/user-data";
import { allergensInText, dietConflicts } from "@/lib/allergens";
import { unitPrice } from "@/lib/pricing";
import type { CompareItem } from "@/lib/schemas";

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
    composition: (p: CompareItem) => (p.nutriscore ? t("compare.nutriscore", { grade: p.nutriscore.toUpperCase() }) : unknown),
    durability: (p: CompareItem) => (p.durability ? t(`compare.duration.${p.durability.unit}`, { value: p.durability.value }) : unknown),
    stock: (p: CompareItem) => (p.inStock === null ? unknown : t(p.inStock ? "compare.inStock" : "compare.soldOut")),
    warranty: (p: CompareItem) => (p.warranty === null ? unknown : t("compare.months", { value: p.warranty })),
    source: (p: CompareItem) =>
      p.source === "manual" ? t("compare.source.manual") : p.source === "sample" ? t("compare.source.sample")
        : p.source === "off" ? "Open Food Facts" : p.url ? new URL(p.url).hostname.replace(/^www\./, "") : unknown,
    loaded: (p: CompareItem) => format.dateTime(new Date(p.loadedAt), { dateStyle: "short", timeStyle: "short" }),
  };
}

/** Co z alergií a diet uživatele produkt porušuje. */
export function useConflicts() {
  const t = useTranslations();
  const { data: { health } } = useUserData();
  return (p: CompareItem): string[] => {
    if (!health || p.source === "sample") return [];
    const words = `${p.name}, ${p.ingredients ?? ""}`;
    const contains = [...new Set([...(p.allergens ?? []), ...p.traces, ...(p.source === "off" ? allergensInText(words) : [])])];
    return [
      ...contains.filter((a) => health.allergies.includes(a)).map((a) => t(`allergens.${a}`)),
      ...(p.source === "off" ? dietConflicts(words, contains).filter((d) => health.diets.includes(d)).map((d) => t(`diets.${d}`)) : []),
    ];
  };
}
