"use client";

import { Images, Plus, ShieldAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ProductDetail, productLabel } from "@/features/products/product-detail";
import { ProductPhoto } from "@/features/products/product-photo";
import { SourceNote } from "@/features/products/source-note";
import { useCheck } from "@/features/products/use-check";
import { categoryFor } from "@/lib/art";
import type { OffProduct } from "@/lib/open-food-facts";

/** Naskenovaný výrobek. Co odporuje alergii nebo dietě, přidat nejde. */
export function ProductHit({ product: p, onAdd }: { product: OffProduct; onAdd: (name: string, category: ReturnType<typeof categoryFor>) => void }) {
  const t = useTranslations();
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const { banned, disliked } = useCheck()(p);
  const category = categoryFor(p.name) ?? (p.db === "beauty" ? "household" : null);
  return (
    <section className="grid gap-4 rounded-lg bg-card p-5">
      <div className="flex items-center gap-4">
        <ProductPhoto src={p.image} name={p.name} category={category ?? undefined} className="size-20" />
        <div className="min-w-0">
          <h2 className="break-words">{p.name}</h2>
          <p className="text-muted-foreground">{p.brand ?? t("product.brandUnknown")}, {p.quantity ?? t("product.sizeUnknown")}</p>
        </div>
      </div>
      {banned.length > 0 ? (
        <p role="alert" className="flex items-start gap-2 font-semibold text-destructive"><ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{t("shop.banned", { list: format.list(banned) })}</p>
      ) : (
        <>
          {p.allergens === null && <p className="font-semibold text-destructive">{t("rec.unverified")}</p>}
          {disliked.length > 0 && <p className="font-semibold text-destructive">{t("rec.disliked", { list: format.list(disliked) })}</p>}
          <Button className="h-13 text-lg font-bold" onClick={() => onAdd(productLabel(p), category)}><Plus aria-hidden />{t("rec.add")}</Button>
        </>
      )}
      <Button variant="outline" onClick={() => setOpen(true)}><Images aria-hidden />{t("product.open")}</Button>
      <SourceNote db={p.db} />
      {open && <ProductDetail start={p} category={category ?? undefined} onAdd={(name, known) => { setOpen(false); onAdd(name, known); }} onClose={() => setOpen(false)} />}
    </section>
  );
}
