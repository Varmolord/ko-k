"use client";

import { Check, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, type Ref } from "react";
import { useMoney } from "@/components/use-money";
import { useUserData } from "@/components/user-data";
import { usePrices } from "@/components/use-prices";
import { useFactsFormat } from "@/components/use-facts-format";
import { goalReasons, isChosenBrand } from "@/lib/goals";
import { categoryFor } from "@/lib/art";
import type { CatalogProduct } from "@/lib/catalog";
import type { Category } from "@/lib/schemas";
import { itemKey } from "@/lib/shopping-list";
import { cn } from "@/lib/utils";
import { ProductDetail, productLabel } from "./product-detail";
import { ProductPhoto } from "./product-photo";
import { useCheck } from "./use-check";

/** `rows`: seznam pod sebou, `grid`: karty do mřížky, `shelf`: vysoké karty vedle sebe, posouvají se do stran. */
type Layout = "rows" | "grid" | "shelf";

/** Skutečné výrobky z katalogu. Plus přidá na seznam, ťuknutí na výrobek otevře detail. Co člověk nesmí, se neukáže. */
export function CatalogList({ products, limit, layout = "rows", ref, onAdd }: {
  products: CatalogProduct[]; limit?: number; layout?: Layout; ref?: Ref<HTMLUListElement>;
  onAdd: (name: string, category: Category) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const check = useCheck();
  const { data: { items, health, profile } } = useUserData();
  const money = useMoney();
  const facts = useFactsFormat();
  const paid = usePrices();
  /** Vlastní cena je spolehlivější než opsaná někým jiným. Obojí je minulost, proto se to u ní píše. */
  const priceOf = (p: CatalogProduct) => {
    const mine = paid.get(itemKey(productLabel(p)));
    if (mine !== undefined) return { value: money(mine), from: t("product.catalog.paid") };
    if (!p.price) return null;
    const { price, perKg, store, date, discounted } = p.price;
    const day = format.dateTime(new Date(`${date}T12:00:00Z`), { day: "numeric", month: "numeric" });
    return { value: perKg ? t("common.perKg", { price: money(price) }) : money(price), from: [store, day, discounted && t("product.prices.discounted")].filter(Boolean).join(", ") };
  };
  const [open, setOpen] = useState<CatalogProduct | null>(null);
  const careful = (health?.allergies.length ?? 0) + (health?.diets.length ?? 0) > 0;

  const shelf = layout === "shelf";
  const checked = products.map((product) => ({ product, ...check(product) }));
  const hidden = checked.filter((c) => c.banned.length > 0).length;
  const shown = checked.filter((c) => !c.banned.length && !c.never && !(shelf && c.disliked.length)).slice(0, limit);
  const categoryOf = (p: CatalogProduct): Category => p.department ?? categoryFor(p.name) ?? "other";

  return (
    <>
      <ul
        ref={ref}
        className={cn("empty:hidden", {
          rows: "divide-y", grid: "grid gap-3 sm:grid-cols-2 xl:grid-cols-3",
          shelf: "-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 py-1 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:scroll-px-0 lg:px-0",
        }[layout])}
      >
        {shown.map(({ product: p, disliked }) => {
          const label = productLabel(p);
          const onList = items.some((i) => !i.done && i.name === label);
          const price = priceOf(p);
          const reasons = goalReasons(p, profile.goals);
          const chosen = isChosenBrand(p, profile.brands);
          const about = [p.brand, p.quantity].filter(Boolean).join(", ");
          return (
            <li key={p.code} className={shelf ? "relative w-40 shrink-0 snap-start sm:w-44" : cn("flex items-center gap-2", layout === "grid" ? "rounded-lg bg-card py-2 pr-2 pl-3" : "py-1.5")}>
              <button type="button" onClick={() => setOpen(p)} className={shelf ? "flex h-full w-full flex-col gap-3 rounded-lg bg-card p-3 text-left hover:bg-accent" : "flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-lg text-left hover:bg-accent"}>
                <ProductPhoto src={p.image} name={p.name} category={categoryOf(p)} className={shelf ? "h-32 w-full rounded-md" : "size-15"} />
                <span className="min-w-0 flex-1 leading-snug">
                  <strong className="line-clamp-2 font-semibold break-words">{p.name}</strong>
                  {about && <span className="block truncate text-[0.9375rem] text-muted-foreground">{about}</span>}
                  {chosen && <span className="block text-sm font-bold text-primary">{t("product.catalog.yourBrand")}</span>}
                  {reasons.length > 0 && <span className="block text-sm">{reasons.map((r) => <span key={r.key} className={cn("block", r.key === "additives" ? "text-muted-foreground" : "font-semibold text-positive")}>{facts.reason(r)}</span>)}</span>}
                  {price && <span className="block text-[0.9375rem]"><strong className="font-display">{price.value}</strong> <span className="text-muted-foreground">{price.from}</span></span>}
                  {careful && p.allergens === null && <span className="block text-sm font-semibold text-destructive">{t("product.catalog.unverified")}</span>}
                  {disliked.length > 0 && <span className="block text-sm font-semibold text-destructive">{t("rec.disliked", { list: format.list(disliked) })}</span>}
                </span>
                <span className="sr-only">, {t("product.open")}</span>
              </button>
              <button
                type="button" disabled={onList} aria-label={t(onList ? "product.catalog.have" : "product.catalog.add", { name: label })} onClick={() => onAdd(label, categoryOf(p))}
                className={cn("grid size-12 shrink-0 place-items-center rounded-full", shelf && "absolute top-25 right-2 ring-4 ring-card", onList ? "bg-secondary text-primary" : "bg-primary text-primary-foreground")}
              >
                {onList ? <Check className="size-6" strokeWidth={3} aria-hidden /> : <Plus className="size-6" strokeWidth={3} aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && !shelf && <p className="font-semibold text-destructive">{t("shop.real.hidden", { count: hidden })}</p>}
      {open && <ProductDetail start={open} category={categoryOf(open)} onAdd={(name, known) => { onAdd(name, known ?? categoryOf(open)); setOpen(null); }} onClose={() => setOpen(null)} />}
    </>
  );
}
