"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import { sameStore } from "@/lib/deals";
import type { ItemPatch } from "@/lib/item-actions";
import { guessCategory } from "@/lib/parse-items";
import type { ListItem } from "@/lib/schemas";
import { CategorySelect } from "./quick-add";
import { Stepper } from "./stepper";
import { useAmounts } from "./use-amounts";

const MAX_STORES = 8;

/** Úprava jedné položky. Ukládá jen to, co se změnilo, aby nepřepsala změnu z jiného telefonu. */
export function EditItem({ item, stores, onSave, onClose }: {
  item: ListItem;
  /** Obchody, které už na seznamu jsou. */
  stores: string[];
  onSave: (patch: ItemPatch) => void; onClose: () => void;
}) {
  const t = useTranslations();
  const { total } = useAmounts();
  const { wallet, data: { profile } } = useUserData();
  const [before] = useState(item);
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity);
  const [category, setCategory] = useState(item.category);
  const [store, setStore] = useState(item.store ?? "");
  const known = [...stores, ...profile.stores, ...wallet.map((w) => (w.kind === "card" ? w.name : w.store))]
    .reduce<string[]>((all, s) => (all.some((x) => sameStore(x, s)) ? all : [...all, s]), []).slice(0, MAX_STORES);

  const save = (event: FormEvent) => {
    event.preventDefault();
    const typed = store.trim().slice(0, 60);
    const next = { name: name.trim(), quantity, category, store: (known.find((s) => sameStore(s, typed)) ?? typed) || null };
    if (!next.name) return;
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
          <label className="grid gap-1 font-semibold">{t("list.category")}<CategorySelect value={category} onChange={setCategory} /></label>
          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-1 font-semibold">{t("list.store")}</legend>
            <div className="flex flex-wrap gap-2">
              {["", ...known].map((s) => (
                <span key={s} className="max-w-full rounded-full border-2 border-secondary">
                  <Choice type="radio" name="obchod" checked={s ? sameStore(s, store) : !store.trim()} onChange={() => setStore(s)}>{s || t("comfort.edit.anywhere")}</Choice>
                </span>
              ))}
            </div>
            <Input value={store} onChange={(e) => setStore(e.target.value)} maxLength={60} aria-label={t("comfort.edit.otherStore")} placeholder={t("comfort.edit.otherStore")} autoComplete="off" />
          </fieldset>
          <Button type="submit" className="h-14 text-lg font-bold">{t("comfort.edit.save")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
