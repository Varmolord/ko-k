"use client";

import { Check, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { findProducts } from "@/app/nakoupit/actions";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { allergensInText, dietConflicts } from "@/lib/allergens";
import type { OffProduct } from "@/lib/open-food-facts";
import type { Category } from "@/lib/schemas";

/** Skutečné výrobky z Open Food Facts. Co obsahuje alergen z profilu, se neukáže. */
export function RealProducts({ query, category }: { query: string; category: Category }) {
  const t = useTranslations();
  const format = useFormatter();
  const { data: { health, items }, addItem } = useUserData();
  const [products, setProducts] = useState<OffProduct[] | null | undefined>();

  useEffect(() => {
    let active = true;
    findProducts(query).catch(() => null).then((found) => active && setProducts(found));
    return () => {
      active = false;
    };
  }, [query]);

  if (products === undefined) return <p role="status">{t("shop.real.loading")}</p>;
  if (products === null) return <p role="status">{t("shop.real.failed")}</p>;

  const checked = products.map((p) => {
    const words = `${p.name}, ${p.ingredients ?? ""}`;
    const contains = [...new Set([...(p.allergens ?? []), ...p.traces, ...allergensInText(words)])];
    const conflict =
      contains.some((a) => health?.allergies.includes(a)) || dietConflicts(words, contains).some((d) => health?.diets.includes(d));
    return { ...p, conflict };
  });
  const safe = checked.filter((p) => !p.conflict);
  const hidden = checked.length - safe.length;

  return (
    <div className="grid gap-3 rounded-md border bg-card p-4">
      {hidden > 0 && <p className="font-semibold text-destructive">{t("shop.real.hidden", { count: hidden })}</p>}
      {safe.length === 0 && <p>{t("shop.real.none")}</p>}
      <ul className="divide-y">
        {safe.map((p) => {
          const label = [p.name, p.brand].filter(Boolean).join(", ").slice(0, 80);
          const onList = items.some((i) => i.name === label);
          return (
            <li key={p.code} className="grid grid-cols-[3.5rem_1fr] gap-3 py-3 sm:grid-cols-[3.5rem_1fr_auto]">
              {p.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- fotky z Open Food Facts nepřeukládáme
                <img src={p.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-14 rounded-sm bg-white object-contain" />
              ) : (
                <span className="size-14 rounded-sm bg-muted" />
              )}
              <div className="min-w-0">
                <p className="font-semibold break-words">{p.name}</p>
                <p className="text-muted-foreground">{p.brand ?? t("common.unknown")}, {p.quantity ?? t("common.unknown")}</p>
                {p.allergens === null ? (
                  <p className="font-semibold text-destructive">{t("rec.unverified")}</p>
                ) : (
                  <p className="text-muted-foreground">
                    {t("shop.real.contains", { list: format.list(p.allergens.map((a) => t(`allergens.${a}`))) || t("common.unknown") })}
                  </p>
                )}
                {p.traces.length > 0 && (
                  <p className="text-muted-foreground">{t("shop.real.traces", { list: format.list(p.traces.map((a) => t(`allergens.${a}`))) })}</p>
                )}
                <a
                  href={`https://world.openfoodfacts.org/product/${p.code}`} target="_blank" rel="noreferrer"
                  className="inline-flex min-h-8 items-center text-primary underline underline-offset-4"
                  aria-label={t("shop.real.detailOf", { name: p.name })}
                >
                  {t("shop.real.detail")}
                </a>
              </div>
              <Button
                size="sm" variant="outline" className="col-start-2 h-11 justify-self-start sm:col-start-3" disabled={onList}
                aria-label={t("shop.real.add", { name: p.name })}
                onClick={() => addItem({ name: label, category, quantity: 1, store: null })}
              >
                {onList ? <Check aria-hidden /> : <Plus aria-hidden />}
                {t(onList ? "rec.added" : "rec.add")}
              </Button>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">
        {t.rich("shop.real.source", {
          off: (text) => <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer" className="underline">{text}</a>,
          odbl: (text) => <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer" className="underline">{text}</a>,
        })}
      </p>
    </div>
  );
}
