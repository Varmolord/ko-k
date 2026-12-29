"use client";

import { useTranslations } from "next-intl";
import { useFactsFormat } from "@/components/use-facts-format";
import { nutrientKeys, type Facts } from "@/lib/facts";

/** Živiny a složení jednoho výrobku. Co databáze nezná, je "neuvedeno". */
export function FactsTable({ facts }: { facts: Facts | null }) {
  const t = useTranslations("facts");
  const cells = useFactsFormat();
  if (!facts) return null;
  const rows = [...nutrientKeys.map((k) => [t(k), cells.nutrient(facts, k)]), [t("additives"), cells.additives(facts)], [t("nova"), cells.nova(facts)], [t("packaging"), cells.packaging(facts)]] as const;
  return (
    <section className="grid gap-2">
      <h3>{t("title")}</h3>
      <dl className="rounded-md bg-background px-4">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b py-2 last:border-b-0"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 text-right font-semibold break-words">{value}</dd></div>
        ))}
      </dl>
    </section>
  );
}
