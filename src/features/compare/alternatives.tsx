"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { findSimilar } from "@/app/porovnavac/actions";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { goalFit } from "@/lib/goals";
import { toCompared } from "@/lib/compare-item";
import { useDeals } from "@/components/use-deals";
import type { CompareItem } from "@/lib/schemas";
import { findAlternatives } from "@/lib/scoring";
import { AddToList } from "./results";
import { useConflicts, useItemFormat } from "./use-item-format";

/** Levnější, lepší a nejvýhodnější alternativa k prvnímu produktu. */
export function Alternatives({ base, others, onAdd }: { base: CompareItem; others: CompareItem[]; onAdd: (item: CompareItem) => void }) {
  const t = useTranslations("compare");
  const cells = useItemFormat();
  const { withDeal } = useDeals();
  const conflictsOf = useConflicts();
  const { data: { profile: { goals: chosen } } } = useUserData();
  const { category, key } = base;
  const findable = category !== null || base.source === "off";
  const [similar, setSimilar] = useState<CompareItem[] | null | "loading">(findable ? "loading" : []);

  useEffect(() => {
    if (!findable) return;
    let active = true;
    findSimilar(category, key, chosen).catch(() => null).then((found) => active && setSimilar(found));
    return () => {
      active = false;
    };
  }, [category, key, findable, chosen]);

  const pool = [...others, ...(Array.isArray(similar) ? similar : [])].filter((i, index, all) => i.key !== base.key && all.findIndex((x) => x.key === i.key) === index);
  const safe = pool.filter((i) => conflictsOf(i).length === 0);
  // Rozhodují cíle, které jde posoudit u výchozího výrobku. Ostatní musí mít tytéž údaje.
  const judged = chosen.filter((g) => goalFit(base, [g]) !== null);
  const goals = judged.length ? judged : null;
  const complete = (i: CompareItem) => !goals || goals.every((g) => goalFit(i, [g]) !== null);
  const found = findAlternatives([base, ...safe].map(withDeal).map((i) => ({ ...toCompared(i, goals), ...(!complete(i) && { composition: null }) })), base.key);
  const noPrice = base.price === null;

  return (
    <section className="grid gap-4">
      <h2>{t("alt.title", { name: base.name })}</h2>
      <div role="status" className="max-w-prose empty:hidden">
        {similar === "loading" && t("alt.loading")}
        {similar === null && t("alt.failed")}
        {!findable && others.length === 0 && t("alt.onlyFood")}
        {safe.length < pool.length && <p className="font-semibold text-destructive">{t("alt.hidden", { count: pool.length - safe.length })}</p>}
      </div>
      <dl className="rounded-lg bg-card px-5">
        {(["cheaper", "better", "value"] as const).map((kind) => {
          const original = safe.find((i) => i.key === found[kind]);
          const item = original && withDeal(original);
          const needsPrice = kind !== "better" && (noPrice || !safe.some((i) => i.price !== null));
          const needsRating = kind !== "cheaper" && found.by === null;
          return (
            <div key={kind} className="grid gap-1 border-b py-5 last:border-b-0 sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="text-lg font-semibold">{t(`alt.${kind}`)}</dt>
              {item ? (
                <dd className="grid gap-2">
                  <p className="font-display text-xl font-bold break-words">{item.name}</p>
                  <p>
                    {[item.brand, item.price !== null && cells.price(item), item.price !== null && item.amount && cells.unit(item),
                      found.by && toCompared(item, goals)[found.by] !== null && (found.by === "composition" ? cells.composition(item, goals) : cells.quality(item))].filter(Boolean).join(", ")}
                  </p>
                  {original && item.price !== original.price && <p className="font-semibold text-positive">{t("dealApplied", { price: cells.price(original) })}</p>}
                  {item.inStock === false && <p className="font-semibold text-destructive">{t("soldOut")}</p>}
                  <p className="text-muted-foreground">
                    {item.url ? <a href={item.url} target="_blank" rel="noreferrer nofollow" className="underline underline-offset-4">{cells.source(item)}</a> : cells.source(item)}
                    {item.source !== "manual" && `, ${t("loadedAt", { time: cells.loaded(item) })}`}
                  </p>
                  {item.source === "off" && item.allergens === null && <p className="font-semibold text-destructive">{t("unverified")}</p>}
                  <div className="flex flex-wrap gap-2">
                    <AddToList item={item} />
                    {!others.some((o) => o.key === item.key) && (
                      <Button variant="outline" onClick={() => onAdd(original!)}><Plus aria-hidden />{t("alt.addToCompare")}</Button>
                    )}
                  </div>
                </dd>
              ) : (
                <dd className="max-w-prose text-muted-foreground">
                  {similar === "loading" ? t("alt.wait") : t(needsPrice ? "alt.needsPrice" : needsRating ? "alt.needsRating" : `alt.none.${kind}`)}
                </dd>
              )}
            </div>
          );
        })}
      </dl>
    </section>
  );
}
