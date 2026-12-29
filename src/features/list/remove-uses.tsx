"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Plate, Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dishArt } from "@/lib/art";
import type { Category } from "@/lib/schemas";

/** Surovina je potřeba na víc jídel: uživatel vybere, pro která ji odebrat. */
export function RemoveUses({ name, category, total, dishes, onRemove, onClose }: {
  name: string; category: Category; total: string;
  /** `amount` spočítá množství pro daná jídla. */
  dishes: { dish: string; amount: (dishes: string[]) => string }[];
  onRemove: (dishes: string[]) => void; onClose: () => void;
}) {
  const t = useTranslations("list.removeUses");
  const [chosen, setChosen] = useState<string[]>([]);
  const amountOf = (all: string[]) => dishes[0]!.amount(all);
  const everything = chosen.length === dishes.length;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("close")}>
        <div className="flex items-center gap-4 pr-14">
          <Tile name={name} category={category} className="size-14" />
          <DialogHeader className="min-w-0 gap-1 text-left">
            <DialogTitle className="text-2xl font-bold">{t("title")}</DialogTitle>
            <DialogDescription className="text-base">{t("hint", { name, total })}</DialogDescription>
          </DialogHeader>
        </div>
        <div className="grid gap-2">
          {dishes.map(({ dish }) => (
            <label key={dish} className="flex min-h-17 cursor-pointer items-center gap-3 rounded-[20px] border-2 border-border py-2 pr-4 pl-2.5 has-checked:border-primary">
              <Plate art={dishArt(dish)} className="size-13" />
              <span className="min-w-0 flex-1 text-lg font-semibold break-words">{dish}</span>
              <span className="text-lg font-semibold tabular-nums">{amountOf([dish])}</span>
              <input
                type="checkbox" checked={chosen.includes(dish)} className="tick tick-square"
                onChange={(e) => setChosen(e.target.checked ? [...chosen, dish] : chosen.filter((d) => d !== dish))}
              />
            </label>
          ))}
        </div>
        <Button variant="ghost" className="h-13 border-2 border-dashed border-input" onClick={() => setChosen(everything ? [] : dishes.map((d) => d.dish))}>{everything ? t("none") : t("all", { total })}</Button>
        <Button className="h-14 text-lg font-bold" disabled={chosen.length === 0} onClick={() => onRemove(chosen)}>
          {chosen.length ? t("confirm", { amount: amountOf(chosen) }) : t("choose")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
