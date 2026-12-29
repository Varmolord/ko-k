"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { PriceInput } from "@/components/price-input";
import { useUserData } from "@/components/user-data";
import { useMoney } from "@/components/use-money";
import { usePrices, usePurchases } from "@/components/use-prices";
import { parsePrice, pricesByStore } from "@/lib/basket";
import type { ItemPatch } from "@/lib/item-actions";
import { itemKey } from "@/lib/shopping-list";
import { guessCategory } from "@/lib/parse-items";
import type { ListItem } from "@/lib/schemas";
import { CategorySelect } from "./quick-add";
import { Stepper } from "./stepper";
import { cleanStore, StoreField, useKnownStores } from "./store-field";
import { useAmounts } from "./use-amounts";

/** Úprava jedné položky. Ukládá jen to, co se změnilo, aby nepřepsala změnu z jiného telefonu. */
export function EditItem({ item, stores, lists = [], onSave, onClose }: {
  item: ListItem;
  /** Obchody, které už na seznamu jsou. */
  stores: string[];
  /** Kam jde věc přesunout, včetně seznamu, na kterém je. */
  lists?: { id: string | null; name: string }[];
  onSave: (patch: ItemPatch) => void; onClose: () => void;
}) {
  const t = useTranslations();
  const { total } = useAmounts();
  const money = useMoney();
  const format = useFormatter();
  const prices = usePrices();
  const [before] = useState(item);
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity);
  const [category, setCategory] = useState(item.category);
  const [store, setStore] = useState(item.store ?? "");
  const [price, setPrice] = useState(item.price === null ? "" : String(item.price).replace(".", ","));
  const [listId, setListId] = useState(item.listId);
  const known = useKnownStores(stores);
  const purchases = usePurchases();
  const { today } = useUserData();
  const byStore = item.uses.length ? [] : (pricesByStore(purchases, today).get(itemKey(name)) ?? []);
  const last = item.uses.length ? undefined : prices.get(itemKey(name));

  const save = (event: FormEvent) => {
    event.preventDefault();
    const amount = parsePrice(price);
    const next = { name: name.trim(), quantity, category, store: cleanStore(store, known), price: amount ?? null, listId };
    if (!next.name || amount === undefined) return;
    onSave(Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== before[key as keyof typeof next])));
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("comfort.close")} aria-describedby={undefined} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
        <DialogHeader className="pr-14 text-left"><DialogTitle className="text-2xl font-bold">{t("comfort.edit.title")}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="grid gap-4">
          <label className="grid gap-1 font-semibold">
            {t("comfort.edit.name")}
            <Input
              value={name} maxLength={80} required autoComplete="off" className="font-normal"
              onChange={(e) => {
                setName(e.target.value);
                // Nový název patří nejspíš jinam. Co už člověk vybral sám, neměníme.
                if (category === before.category || category === guessCategory(name)) setCategory(guessCategory(e.target.value) ?? before.category);
              }}
            />
          </label>
          <div className="flex min-h-11 items-center justify-between gap-4 font-semibold">
            {t("comfort.edit.amount")}
            {item.uses.length ? <span className="text-right font-normal">{t("comfort.edit.fromDishes", { total: total(item.uses) })}</span> : <Stepper name={name} value={quantity} onChange={setQuantity} />}
          </div>
          <PriceInput label={t(item.uses.length ? "price.all" : "price.each")} value={price} onChange={setPrice} hint={last === undefined ? undefined : t("price.lastHint", { price: money(last) })} />
          {byStore.length > 0 && (
            <div className="grid gap-1 rounded-lg bg-secondary/60 px-4 py-3">
              <h3 className="text-base">{t("cheapest.item")}</h3>
              <ul>
                {byStore.slice(0, 5).map((p) => (
                  <li key={p.store} className="flex justify-between gap-4"><span className="min-w-0 break-words">{p.store}</span><span className="shrink-0 tabular-nums"><strong>{money(p.price)}</strong> <span className="text-muted-foreground">({format.dateTime(new Date(`${p.date}T12:00:00Z`), { day: "numeric", month: "numeric" })})</span></span></li>
                ))}
              </ul>
            </div>
          )}
          <label className="grid gap-1 font-semibold">{t("list.category")}<CategorySelect value={category} onChange={setCategory} /></label>
          <StoreField known={known} value={store} none={t("comfort.edit.anywhere")} onChange={setStore} />
          {lists.length > 1 && (
            <label className="grid gap-1 font-semibold">
              {t("lists.label")}
              <NativeSelect value={listId ?? ""} onChange={(e) => setListId(e.target.value || null)} className="font-normal">
                {lists.map((l) => <option key={l.id} value={l.id ?? ""}>{l.name}</option>)}
              </NativeSelect>
            </label>
          )}
          <Button type="submit" className="h-14 text-lg font-bold">{t("comfort.edit.save")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
