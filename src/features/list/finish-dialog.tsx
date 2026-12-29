"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Tile } from "@/components/art";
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
import { useAmounts } from "./use-amounts";
import { cleanStore, StoreField, useKnownStores } from "./store-field";

/** Konec nákupu: koupené věci zmizí ze seznamu a zůstanou v historii. */
export function FinishDialog({ items: all, listName, store, stores, removeItems, onClose }: {
  /** Všechno z tohohle nákupu, odškrtnuté i ne. */
  items: ListItem[]; listName: string | null; store: string | null; stores: string[];
  removeItems: ItemActions["removeItems"]; onClose: () => void;
}) {
  const t = useTranslations("finish");
  const comfort = useTranslations("comfort");
  const money = useMoney();
  const prices = usePrices(store);
  const purchases = usePurchases();
  const known = useKnownStores(stores);
  const open = all.filter((i) => !i.done);
  /** Co člověk zapomněl odškrtnout, ale má. */
  const [also, setAlso] = useState<string[]>([]);
  const items = all.filter((i) => i.done || also.includes(i.id));
  const left = all.filter((i) => !i.done && !also.includes(i.id));
  const { itemTotal } = useAmounts();
  const used = [...new Set(items.map((i) => i.store))];
  const [where, setWhere] = useState(store ?? (used.length === 1 ? used[0] ?? "" : ""));
  const [paid, setPaid] = useState("");
  const { sum, missing } = basketTotal(items, prices);
  const total = parsePrice(paid, 1_000_000);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (total === undefined || items.length === 0) return;
    const id = newId();
    const bought = cleanStore(where, known);
    const undo = removeItems(items.map((i) => i.id));
    const paidPrices = lastPrices(purchases, bought, bought !== null);
    void purchaseLog.save({ id, date: todayInPrague(), list: listName?.slice(0, 40) ?? null, store: bought, total, items: [...purchasedItems(items, paidPrices), ...purchasedItems(left, paidPrices, false)].slice(0, 500) });
    onClose();
    notice.show(t("saved"), { label: comfort("undo"), run: () => { undo(); void purchaseLog.remove(id); } });
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={comfort("close")} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold">{t("title")}</DialogTitle>
          <DialogDescription className="text-base">{t("text", { count: items.length })} {left.length > 0 && t("left", { count: left.length })}</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="grid gap-4">
          {open.length > 0 && (
            <fieldset className="grid min-w-0 gap-1 rounded-lg bg-secondary/60 p-3">
              <legend className="sr-only">{t("forgot")}</legend>
              <div className="flex flex-wrap items-center justify-between gap-x-4 px-1">
                <p aria-hidden className="font-semibold">{t("forgot")}</p>
                <button type="button" onClick={() => setAlso(also.length === open.length ? [] : open.map((i) => i.id))} className="min-h-11 font-semibold text-primary underline underline-offset-4">{t(also.length === open.length ? "none" : "all")}</button>
              </div>
              <ul className="max-h-60 overflow-y-auto">
                {open.map((i) => (
                  <li key={i.id}>
                    <label className="flex min-h-13 cursor-pointer items-center gap-3 rounded-md px-1 py-1">
                      <Tile name={i.name} category={i.category} className="size-10 rounded-sm" />
                      <span className="min-w-0 flex-1 leading-snug"><strong className="break-words">{i.name}</strong> <span className="text-[0.9375rem] text-muted-foreground">{itemTotal(i)}</span></span>
                      <input type="checkbox" aria-label={i.name} className="tick tick-done" checked={also.includes(i.id)} onChange={(e) => setAlso(e.target.checked ? [...also, i.id] : also.filter((id) => id !== i.id))} />
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          <PriceInput label={t("paid")} value={paid} max={1_000_000} onChange={setPaid} hint={sum > 0 ? t(missing ? "sumPart" : "sum", { price: money(sum), count: missing }) : t("optional")} />
          <StoreField known={known} value={where} none={t("noStore")} onChange={setWhere} />
          <Button type="submit" className="h-14 text-lg font-bold" disabled={items.length === 0}>{t("save")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
