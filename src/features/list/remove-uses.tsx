"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Surovina je potřeba na víc jídel: uživatel vybere, pro která ji odebrat. */
export function RemoveUses({ name, total, dishes, onRemove, onClose }: {
  name: string; total: string;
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
      <DialogContent closeLabel={t("close")} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="font-label text-4xl font-bold">{t("title")}</DialogTitle>
          <DialogDescription className="text-base">{t("hint", { name, total })}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {dishes.map(({ dish }) => (
            <label key={dish} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-md border-2 border-input px-4 py-2 has-checked:border-primary has-checked:bg-secondary">
              <input
                type="checkbox" checked={chosen.includes(dish)} className="size-6 shrink-0 accent-primary"
                onChange={(e) => setChosen(e.target.checked ? [...chosen, dish] : chosen.filter((d) => d !== dish))}
              />
              <span className="min-w-0 flex-1 text-lg font-semibold break-words">{dish}</span>
              <span className="text-lg tabular-nums">{amountOf([dish])}</span>
            </label>
          ))}
        </div>
        <Button variant="outline" onClick={() => setChosen(everything ? [] : dishes.map((d) => d.dish))}>{everything ? t("none") : t("all", { total })}</Button>
        <Button className="h-13 text-lg" disabled={chosen.length === 0} onClick={() => onRemove(chosen)}>
          {chosen.length ? t("confirm", { amount: amountOf(chosen) }) : t("choose")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
