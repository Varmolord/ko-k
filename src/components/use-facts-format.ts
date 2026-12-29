import { useFormatter, useTranslations } from "next-intl";
import type { Facts, Nutrient } from "@/lib/facts";
import type { Reason } from "@/lib/goals";

/** Hodnoty složení tak, jak je vidí člověk. */
export function useFactsFormat() {
  const t = useTranslations();
  const format = useFormatter();
  const unknown = t("common.unknown");
  const number = (n: number) => format.number(n, { maximumFractionDigits: 2 });
  return {
    nutrient: (f: Facts | null, key: Nutrient) => (f?.[key] == null ? unknown : t(key === "kcal" ? "facts.inKcal" : "facts.inGrams", { value: number(f[key]) })),
    additives: (f: Facts | null) => (f?.additives == null ? unknown : f.additives === 0 ? t("facts.none") : f.codes.length ? `${f.additives} (${f.codes.join(", ")})` : String(f.additives)),
    nova: (f: Facts | null) => (f?.nova ? t(`facts.novaLevel.${f.nova as 1 | 2 | 3 | 4}`) : unknown),
    packaging: (f: Facts | null) => (f?.packaging.length ? format.list(f.packaging.map((p) => t(`facts.pack.${p}`))) : unknown),
    reason: ({ key, value }: Reason) => t(`facts.reason.${key}`, { value: typeof value === "number" ? value : String(value) }),
  };
}
