"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Tile } from "@/components/art";
import { notice } from "@/components/notice";
import { PriceInput } from "@/components/price-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMoney } from "@/components/use-money";
import { useUserData } from "@/components/user-data";
import { useAmounts } from "@/features/list/use-amounts";
import { linePrice, parsePrice } from "@/lib/basket";
import { healthConflicts } from "@/lib/frequent";
import { purchaseLog } from "@/lib/purchase-log";
import type { Purchase } from "@/lib/schemas";
import { asDate } from "./history-view";

const none = new Map<string, number>();

/** Jeden nákup: co se koupilo, za kolik, a vybrané věci zpátky na seznam. */
export function PurchaseDialog({ purchase, title, onClose }: { purchase: Purchase; title: string; onClose: () => void }) {
  const t = useTranslations("history");
  const all = useTranslations();
  const format = useFormatter();
  const money = useMoney();
  const { itemTotal } = useAmounts();
  const { addAgain, lists, data: { health } } = useUserData();
  const rows = purchase.items.map((item) => {
    const { allergens, diets } = healthConflicts(item.name, health);
    return { item, conflicts: [...allergens.map((a) => all(`allergens.${a}`)), ...diets.map((d) => all(`diets.${d}`))] };
  });
  // Co mezitím přibylo mezi alergie, předem nevybíráme.
  const [off, setOff] = useState(() => rows.flatMap((r, i) => (r.conflicts.length ? [i] : [])));
  const [paid, setPaid] = useState<string | null>(null);
  const chosen = purchase.items.filter((_, i) => !off.includes(i));
  const total = paid === null ? purchase.total : parsePrice(paid, 1_000_000);

  const again = () => {
    const undo = addAgain(chosen);
    onClose();
    notice.show(t("added", { count: chosen.length, list: lists.active?.name ?? all("list.title") }), { label: all("comfort.undo"), run: undo });
  };
  const remove = () => {
    void purchaseLog.remove(purchase.id);
    onClose();
    notice.show(t("removed"), { label: all("comfort.undo"), run: () => void purchaseLog.save(purchase) });
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={all("comfort.close")} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold break-words">{title}</DialogTitle>
          <DialogDescription className="text-base">{format.dateTime(asDate(purchase.date), { dateStyle: "full" })}{purchase.list && purchase.store ? `, ${purchase.list}` : ""}</DialogDescription>
        </DialogHeader>
        <ul className="-mx-2">
          {rows.map(({ item, conflicts }, i) => {
            const price = linePrice(item, none);
            return (
              <li key={i}>
                <label className="flex min-h-15 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5">
                  <input type="checkbox" className="tick tick-square" checked={!off.includes(i)} onChange={(e) => setOff(e.target.checked ? off.filter((n) => n !== i) : [...off, i])} />
                  <Tile name={item.name} category={item.category} className="size-10 rounded-sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-snug font-semibold break-words">{item.name}</span>
                    <span className="text-[0.9375rem] text-muted-foreground">{itemTotal(item)}</span>
                    {conflicts.length > 0 && <span className="block text-[0.9375rem] leading-snug font-semibold text-destructive">{all("comfort.review.conflict", { list: format.list(conflicts) })}</span>}
                  </span>
                  {price && <span className="shrink-0 tabular-nums">{money(price.value)}</span>}
                </label>
              </li>
            );
          })}
        </ul>
        <Button className="h-14 text-lg font-bold" disabled={chosen.length === 0} onClick={again}>{t("again", { count: chosen.length })}</Button>
        {paid === null ? (
          <div className="flex min-h-11 items-center justify-between gap-4">
            <p><span className="text-muted-foreground">{t("paid")}</span> <strong>{purchase.total === null ? t("unknown") : money(purchase.total)}</strong></p>
            <Button variant="ghost" onClick={() => setPaid(purchase.total === null ? "" : String(purchase.total).replace(".", ","))}>{t(purchase.total === null ? "addPaid" : "changePaid")}</Button>
          </div>
        ) : (
          <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); if (total === undefined) return; void purchaseLog.save({ ...purchase, total }); setPaid(null); }}>
            <PriceInput label={t("paid")} value={paid} max={1_000_000} onChange={setPaid} />
            <Button type="submit" variant="outline">{t("savePaid")}</Button>
          </form>
        )}
        <Button variant="ghost" className="justify-self-start text-destructive hover:text-destructive" onClick={remove}>{t("remove")}</Button>
      </DialogContent>
    </Dialog>
  );
}
