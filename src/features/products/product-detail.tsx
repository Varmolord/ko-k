"use client";

import { Check, Plus, ShieldAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { FactsTable } from "@/components/facts-table";
import { useMoney } from "@/components/use-money";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useUserData } from "@/components/user-data";
import { categoryFor } from "@/lib/art";
import type { OffProduct } from "@/lib/open-food-facts";
import type { CommunityPrice } from "@/lib/open-prices";
import type { Category } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { loadDetails, type ProductDetails } from "./actions";
import { Gallery } from "./gallery";
import { OfferList } from "./offer-list";
import { SourceNote } from "./source-note";
import { useCheck } from "./use-check";

/** Co o výrobku víme už před načtením detailu. */
export type ProductStart = Pick<OffProduct, "code" | "name" | "brand" | "quantity" | "allergens" | "traces" | "ingredients" | "nutriscore"> & Partial<Pick<OffProduct, "db" | "photos" | "facts">>;

export const productLabel = (p: Pick<OffProduct, "name" | "brand">) => [p.name, p.brand].filter(Boolean).join(", ").slice(0, 80);

/** Všechno o jednom výrobku: na mobilu spodní panel, na počítači okno. */
export function ProductDetail({ start, category, onAdd, onClose }: {
  start: ProductStart;
  category?: Category;
  /** Bez něj se výrobek přidá rovnou na seznam. */
  onAdd?: (name: string, category: Category | null) => void;
  onClose: () => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const check = useCheck();
  const { data: { items }, addItems } = useUserData();
  const [details, setDetails] = useState<ProductDetails | "loading">("loading");
  const { code, db: startDb } = start;
  /** Okno nemá vlastní spouštěč, fokus proto vracíme na tlačítko, které ho otevřelo. */
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));

  useEffect(() => {
    let active = true;
    loadDetails(code, startDb).catch((): ProductDetails => ({ product: null, prices: null, offers: null })).then((d) => active && setDetails(d));
    return () => {
      active = false;
    };
  }, [code, startDb]);

  const loaded = details === "loading" ? null : details;
  const p: ProductStart = loaded?.product ?? start;
  const db = p.db ?? "food";
  const photos = p.photos ?? [];
  // Přísnější z obou zdrojů: vyhledávač i detail mohou znát alergen, který ten druhý nemá.
  const checks = [check(start), check(p)];
  const banned = [...new Set(checks.flatMap((c) => c.banned))];
  const disliked = [...new Set(checks.flatMap((c) => c.disliked))];
  const label = productLabel(start);
  const onList = items.some((i) => !i.done && i.name === label);
  const add = () => {
    const known = category ?? categoryFor(p.name) ?? (db === "beauty" ? "household" as const : null);
    if (onAdd) onAdd(label, known);
    else addItems([{ name: label, category: known ?? "other", quantity: 1, store: null }]);
  };
  const names = (list: NonNullable<ProductStart["allergens"]>) => format.list(list.map((a) => t(`allergens.${a}`)));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("common.close")} className="sm:max-w-2xl lg:max-w-4xl" onCloseAutoFocus={(e) => { e.preventDefault(); opener?.focus(); }}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl leading-tight font-bold break-words">{p.name}</DialogTitle>
          <DialogDescription className="text-base">{p.brand ?? t("product.brandUnknown")}, {p.quantity ?? t("product.sizeUnknown")}</DialogDescription>
        </DialogHeader>
        <div className={cn("grid min-w-0 gap-6", photos.length > 0 && "short:sm:grid-cols-[15rem_1fr] lg:grid-cols-[22rem_1fr]")}>
          <Gallery name={p.name} db={db} photos={photos.map((photo) => ({ ...photo, label: t(`product.photo.${photo.kind}`) }))} />
          <div className="grid min-w-0 content-start gap-6">
            <p role="status" className="empty:hidden">
              {!loaded ? t("product.loading") : !loaded.product ? t("product.failed") : ""}
            </p>
            {banned.length > 0 ? (
              <p role="alert" className="flex items-start gap-2 font-semibold text-destructive"><ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{t("shop.banned", { list: format.list(banned) })}</p>
            ) : (
              <div className="grid gap-2">
                {p.allergens === null && <p className="font-semibold text-destructive">{t("rec.unverified")}</p>}
                {disliked.length > 0 && <p className="font-semibold text-destructive">{t("rec.disliked", { list: format.list(disliked) })}</p>}
                <Button className="h-13 text-lg font-bold" disabled={onList} onClick={add}>
                  {onList ? <Check aria-hidden /> : <Plus aria-hidden />}{t(onList ? "rec.added" : "rec.add")}
                </Button>
              </div>
            )}
            <Prices prices={loaded ? loaded.prices : "loading"} />
            {loaded && loaded.offers && loaded.offers.length > 0 && (
              <section className="grid gap-1">
                <h3>{t("product.offers.title")}</h3>
                <OfferList offers={loaded.offers} />
              </section>
            )}
            {db === "food" && <NutriScore grade={p.nutriscore} />}
            <section className="grid gap-1">
              <h3>{t("product.composition")}</h3>
              <p><strong>{t("product.allergens")}:</strong> {(p.allergens && names(p.allergens)) || t("common.unknown")}</p>
              {p.traces.length > 0 && <p>{t("shop.real.traces", { list: names(p.traces) })}</p>}
              <p className="break-words whitespace-pre-line text-muted-foreground">{p.ingredients ?? t("product.noIngredients")}</p>
            </section>
            <FactsTable facts={p.facts ?? start.facts ?? null} />
            <SourceNote db={db} prices />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Prices({ prices }: { prices: CommunityPrice[] | null | "loading" }) {
  const t = useTranslations();
  const format = useFormatter();
  const money = useMoney();
  return (
    <section className="grid gap-2">
      <h3>{t("product.prices.title")}</h3>
      {prices === "loading" ? <p>{t("product.prices.loading")}</p> : prices === null ? <p>{t("product.prices.failed")}</p> : prices.length === 0 ? (
        <p>{t("product.prices.none")}</p>
      ) : (
        <>
          <p className="text-muted-foreground">{t("product.prices.hint")}</p>
          <ul className="divide-y rounded-md bg-background px-4">
            {prices.map((p, i) => (
              <li key={i} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 py-2.5">
                <span className="min-w-0">
                  <span className="font-semibold break-words">{p.store ?? t("product.prices.storeUnknown")}</span>, {p.city ?? t("product.prices.cityUnknown")}
                  <span className="block text-sm text-muted-foreground">{format.dateTime(new Date(`${p.date}T12:00:00Z`), { dateStyle: "medium" })}</span>
                </span>
                <span className="text-right">
                  <strong className={cn("font-display text-lg", p.old && "text-muted-foreground")}>{p.perKg ? t("common.perKg", { price: money(p.price) }) : money(p.price)}</strong>
                  {(p.old || p.discounted) && <span className="block text-sm font-semibold">{format.list([p.old && t("product.prices.old"), p.discounted && t("product.prices.discounted")].filter((x) => x !== false))}</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

const grades = { a: "bg-[#038141] text-white", b: "bg-[#85bb2f] text-[#14204a]", c: "bg-[#fecb02] text-[#14204a]", d: "bg-[#ee8100] text-[#14204a]", e: "bg-[#c8320a] text-white" };

function NutriScore({ grade }: { grade: OffProduct["nutriscore"] }) {
  const t = useTranslations();
  return (
    <section className="grid gap-2">
      <h3>Nutri-Score: {grade ? grade.toUpperCase() : t("common.unknown")}</h3>
      {grade && (
        <>
          <p aria-hidden className="flex gap-1">
            {(Object.keys(grades) as (keyof typeof grades)[]).map((g) => (
              <span key={g} className={cn("grid size-9 place-items-center rounded-sm font-bold uppercase", g === grade ? `${grades[g]} scale-110` : "bg-secondary text-muted-foreground")}>{g}</span>
            ))}
          </p>
          <p className="text-sm text-muted-foreground">{t("product.nutriHint")}</p>
        </>
      )}
    </section>
  );
}
