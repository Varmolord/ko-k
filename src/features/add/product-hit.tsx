"use client";

import { Plus, ShieldAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { allergensInText, dietConflicts } from "@/lib/allergens";
import { categoryFor } from "@/lib/art";
import type { OffProduct } from "@/lib/open-food-facts";

/** Naskenovaný výrobek. Co odporuje alergii nebo dietě, přidat nejde. */
export function ProductHit({ product: p, onAdd }: { product: OffProduct; onAdd: (name: string, category: ReturnType<typeof categoryFor>) => void }) {
  const t = useTranslations();
  const format = useFormatter();
  const { data: { health } } = useUserData();
  const words = `${p.name}, ${p.ingredients ?? ""}`;
  const contains = [...new Set([...(p.allergens ?? []), ...p.traces, ...allergensInText(words)])];
  const banned = [
    ...contains.filter((a) => health?.allergies.includes(a)).map((a) => t(`allergens.${a}`)),
    ...dietConflicts(words, contains).filter((d) => health?.diets.includes(d)).map((d) => t(`diets.${d}`)),
  ];
  const label = [p.name, p.brand].filter(Boolean).join(", ").slice(0, 80);
  const category = categoryFor(p.name);
  return (
    <section className="grid gap-4 rounded-lg bg-card p-5">
      <div className="flex items-center gap-4">
        {p.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- fotky z Open Food Facts nepřeukládáme
          <img src={p.image} alt="" referrerPolicy="no-referrer" className="size-20 shrink-0 rounded-2xl bg-white object-contain" />
        ) : <Tile name={p.name} category={category ?? undefined} className="size-20" />}
        <div className="min-w-0">
          <h2 className="break-words">{p.name}</h2>
          <p className="text-muted-foreground">{p.brand ?? t("common.unknown")}, {p.quantity ?? t("common.unknown")}</p>
        </div>
      </div>
      {banned.length > 0 ? (
        <p role="alert" className="flex items-start gap-2 font-semibold text-destructive"><ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{t("shop.banned", { list: format.list(banned) })}</p>
      ) : (
        <>
          {p.allergens === null && <p className="font-semibold text-destructive">{t("rec.unverified")}</p>}
          <Button className="h-13 text-lg font-bold" onClick={() => onAdd(label, category)}><Plus aria-hidden />{t("rec.add")}</Button>
        </>
      )}
      <p className="text-sm text-muted-foreground">
        {t.rich("shop.real.source", {
          off: (text) => <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer" className="underline">{text}</a>,
          odbl: (text) => <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer" className="underline">{text}</a>,
        })}
      </p>
    </section>
  );
}
