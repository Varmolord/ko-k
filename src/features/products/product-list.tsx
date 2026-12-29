"use client";

import { Check, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { categoryFor } from "@/lib/art";
import type { OffProduct } from "@/lib/open-food-facts";
import type { Category } from "@/lib/schemas";
import { ProductDetail, productLabel } from "./product-detail";
import { ProductPhoto } from "./product-photo";
import { SourceNote } from "./source-note";
import { useCheck } from "./use-check";

/** Skutečné výrobky k výběru. Co odporuje alergii nebo dietě, se neukáže, "nemám rád" jde na konec. */
export function ProductList({ products, category, onAdd }: { products: OffProduct[]; category?: Category; onAdd: (name: string, category: Category | null) => void }) {
  const t = useTranslations();
  const format = useFormatter();
  const check = useCheck();
  const { data: { items } } = useUserData();
  const [open, setOpen] = useState<OffProduct | null>(null);

  const checked = products.map((product) => ({ product, ...check(product) }));
  const allowed = checked.filter((c) => !c.banned.length);
  const hidden = checked.length - allowed.length;
  const shown = allowed.filter((c) => !c.never).sort((a, b) => Number(a.disliked.length > 0) - Number(b.disliked.length > 0));

  return (
    <>
      {hidden > 0 && <p className="font-semibold text-destructive">{t("shop.real.hidden", { count: hidden })}</p>}
      {shown.length === 0 && <p>{t("shop.real.none")}</p>}
      <ul className="@container divide-y empty:hidden">
        {shown.map(({ product: p, disliked }) => {
          const label = productLabel(p);
          const onList = items.some((i) => !i.done && i.name === label);
          return (
            <li key={p.code} className="grid grid-cols-[4rem_1fr] gap-x-4 gap-y-2 py-3 @lg:grid-cols-[4rem_1fr_auto]">
              <ProductPhoto src={p.image} name={p.name} category={category} className="size-16" />
              <div className="min-w-0">
                <p className="font-semibold break-words">{p.name}</p>
                <p className="text-muted-foreground">{p.brand ?? t("product.brandUnknown")}, {p.quantity ?? t("product.sizeUnknown")}</p>
                {p.allergens === null ? (
                  <p className="font-semibold text-destructive">{t("rec.unverified")}</p>
                ) : (
                  <p className="text-muted-foreground">{t("shop.real.contains", { list: format.list(p.allergens.map((a) => t(`allergens.${a}`))) || t("common.unknown") })}</p>
                )}
                {p.traces.length > 0 && <p className="text-muted-foreground">{t("shop.real.traces", { list: format.list(p.traces.map((a) => t(`allergens.${a}`))) })}</p>}
                {disliked.length > 0 && <p className="font-semibold text-destructive">{t("rec.disliked", { list: format.list(disliked) })}</p>}
              </div>
              <div className="col-span-full flex flex-wrap items-center gap-2 @lg:col-span-1 @lg:flex-col @lg:items-stretch">
                <Button size="sm" variant="outline" disabled={onList} aria-label={t("shop.real.add", { name: p.name })} onClick={() => onAdd(label, category ?? categoryFor(p.name))}>
                  {onList ? <Check aria-hidden /> : <Plus aria-hidden />}{t(onList ? "rec.added" : "rec.add")}
                </Button>
                <Button size="sm" variant="link" className="underline" aria-label={t("product.openOf", { name: p.name })} onClick={() => setOpen(p)}>{t("product.open")}</Button>
              </div>
            </li>
          );
        })}
      </ul>
      <SourceNote db="food" />
      {open && <ProductDetail start={open} category={category} onAdd={onAdd} onClose={() => setOpen(null)} />}
    </>
  );
}
