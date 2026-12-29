"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { notice } from "@/components/notice";
import { PriceInput } from "@/components/price-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMoney } from "@/components/use-money";
import { usePrices, usePurchases } from "@/components/use-prices";
import { basketTotal, lastPrices, parsePrice, purchasedItems } from "@/lib/basket";
import { todayInPrague } from "@/lib/dates";
import { newId, type ItemActions } from "@/lib/item-actions";
import { purchaseLog } from "@/lib/purchase-log";
import type { ListItem } from "@/lib/schemas";
import { cleanStore, StoreField, useKnownStores } from "./store-field";

/** Konec nákupu: koupené věci zmizí ze seznamu a zůstanou v historii. */
export function FinishDialog({ items, left, listName, store, stores, removeItems, onClose }: {
  /** Co je v košíku. */
  items: ListItem[]; left: number; listName: string | null; store: string | null; stores: string[];
  removeItems: ItemActions["removeItems"]; onClose: () => void;
}) {
  const t = useTranslations("finish");
  const comfort = useTranslations("comfort");
  const money = useMoney();
  const prices = usePrices(store);
  const purchases = usePurchases();
  const known = useKnownStores(stores);
  const used = [...new Set(items.map((i) => i.store))];
  const [where, setWhere] = useState(store ?? (used.length === 1 ? used[0] ?? "" : ""));
  const [paid, setPaid] = useState("");
  const { sum, missing } = basketTotal(items, prices);
  const total = parsePrice(paid, 1_000_000);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (total === undefined) return;
    const id = newId();
    const bought = cleanStore(where, known);
    const undo = removeItems(items.map((i) => i.id));
    void purchaseLog.save({ id, date: todayInPrague(), list: listName?.slice(0, 40) ?? null, store: bought, total, items: purchasedItems(items, lastPrices(purchases, bought, bought !== null)).slice(0, 500) });
    onClose();
    notice.show(t("saved"), { label: comfort("undo"), run: () => { undo(); void purchaseLog.remove(id); } });
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={comfort("close")} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold">{t("title")}</DialogTitle>
          <DialogDescription className="text-base">{t("text", { count: items.length })} {left > 0 && t("left", { count: left })}</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="grid gap-4">
          <PriceInput label={t("paid")} value={paid} max={1_000_000} onChange={setPaid} hint={sum > 0 ? t(missing ? "sumPart" : "sum", { price: money(sum), count: missing }) : t("optional")} />
          <StoreField known={known} value={where} none={t("noStore")} onChange={setWhere} />
          <Button type="submit" className="h-14 text-lg font-bold">{t("save")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
