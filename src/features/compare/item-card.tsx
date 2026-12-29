"use client";

import { Images, Pencil, ShieldAlert, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useDiscountText } from "@/components/discount-value";
import { useDeals } from "@/components/use-deals";
import { useMoney } from "@/components/use-money";
import { useUserData } from "@/components/user-data";
import { ProductDetail } from "@/features/products/product-detail";
import { ProductPhoto } from "@/features/products/product-photo";
import { isFood } from "@/features/products/use-check";
import type { Candidate } from "@/lib/providers/types";
import type { CompareItem } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { EditDialog } from "./edit-dialog";
import { startOf, useConflicts, useItemFormat } from "./use-item-format";

export function ItemCard({ item, note, onChange, onRemove }: {
  item: Candidate; note?: string; onChange: (item: CompareItem) => void; onRemove: () => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const cells = useItemFormat();
  const conflicts = useConflicts()(item);
  const { data: { health } } = useUserData();
  const [editing, setEditing] = useState(false);
  const [detail, setDetail] = useState(false);
  const { dealOf } = useDeals();
  const discountText = useDiscountText();
  const money = useMoney();
  const deal = dealOf(item);
  const watched = (health?.allergies.length ?? 0) + (health?.diets.length ?? 0) > 0;

  return (
    <li className="grid grid-cols-[auto_1fr_auto] content-start items-start gap-x-4 gap-y-3 rounded-lg bg-card p-4">
      <ProductPhoto src={item.image} name={item.name} className="size-16" />
      <div className="min-w-0">
        {note && <p className="text-sm font-semibold text-primary">{note}</p>}
        <h3 className="text-xl break-words">{item.name}</h3>
        <p className="mt-1 font-display text-xl font-extrabold">{item.price === null && !item.foreignCurrency ? t("common.priceUnknown") : cells.price(item)}{item.amount && `, ${cells.amount(item)}`}</p>
        <p className="text-muted-foreground">
          {item.url ? (
            <a href={item.url} target="_blank" rel="noreferrer nofollow" className="underline underline-offset-4">{cells.source(item)}</a>
          ) : cells.source(item)}
          {(item.source === "url" || item.source === "off") && `, ${t("compare.loadedAt", { time: cells.loaded(item) })}`}
        </p>
        {deal && (
          <p className={cn("mt-1 font-semibold", deal.state === "applied" && "text-positive")}>
            {deal.state === "min"
              ? t("compare.deal.min", { discount: discountText(deal.coupon.discount), min: money(deal.coupon.minPurchase ?? 0) })
              : t(`compare.deal.${deal.state}`, { discount: discountText(deal.coupon.discount), price: money(deal.price) })}
          </p>
        )}
        {deal?.state === "check" && <p className="text-muted-foreground">{[deal.coupon.category && t(`categories.${deal.coupon.category}`), deal.coupon.conditions].filter(Boolean).join(", ")}</p>}
        {item.inStock === false && <p className="mt-1 font-semibold text-destructive">{t("compare.soldOut")}</p>}
        {conflicts.length > 0 ? (
          <p className="mt-1 flex items-start gap-2 font-semibold text-destructive">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            {t("compare.conflict", { list: format.list(conflicts) })}
          </p>
        ) : (
          watched && (item.source === "off" || (item.partner && isFood(item.name))) && item.allergens === null && <p className="mt-1 font-semibold text-destructive">{t("rec.unverified")}</p>
        )}
      </div>
      <Button variant="ghost" size="icon" aria-label={t("compare.remove", { name: item.name })} onClick={onRemove}><X aria-hidden /></Button>
      <div className="col-span-3 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
          <Pencil aria-hidden />
          {t(item.price === null ? "compare.edit.fill" : "compare.edit.change")}
          <span className="sr-only">: {item.name}</span>
        </Button>
        {item.source === "off" && (
          <Button variant="ghost" size="sm" aria-label={t("product.openOf", { name: item.name })} onClick={() => setDetail(true)}><Images aria-hidden />{t("product.open")}</Button>
        )}
      </div>
      {detail && <ProductDetail start={startOf(item)} onClose={() => setDetail(false)} />}
      {editing && <EditDialog item={item} onClose={() => setEditing(false)} onSave={(next) => { onChange(next); setEditing(false); }} />}
    </li>
  );
}
