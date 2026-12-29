"use client";

import { Check, ScanBarcode, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog as Primitive } from "radix-ui";
import { useState } from "react";
import { Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { CardPicker } from "@/features/wallet/show-code";
import type { CardCode } from "@/features/wallet/card-code";
import type { WalletCard } from "@/lib/deals";
import type { ItemActions } from "@/lib/item-actions";
import { categorySchema, type ListItem } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { useAmounts } from "./use-amounts";

/** Nákup v obchodě: velké řádky na jedno ťuknutí palcem a karta vždycky po ruce. */
export function StoreMode({ items, store, actions, load, onClose }: {
  items: ListItem[]; store: string | null; actions: ItemActions; load?: Parameters<typeof CardCode>[0]["load"]; onClose: () => void;
}) {
  const t = useTranslations("list");
  const { itemTotal } = useAmounts();
  const { wallet } = useUserData();
  const [paying, setPaying] = useState(false);
  const cards = wallet.filter((i): i is WalletCard => i.kind === "card");
  const done = items.filter((i) => i.done).length;
  // Pořadí se při odškrtnutí nemění, aby řádky neuskakovaly pod prstem.
  const sorted = categorySchema.options.flatMap((c) => items.filter((i) => i.category === c));
  const all = items.length > 0 && done === items.length;

  return (
    <Primitive.Root open onOpenChange={(open) => !open && onClose()}>
      <Primitive.Portal>
        <Primitive.Content aria-describedby={undefined} tabIndex={-1} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }} className="fixed inset-0 z-45 flex flex-col bg-background outline-none">
          <header className="shrink-0 rounded-b-xl bg-hero px-5 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-5 text-hero-foreground">
            <div className="mx-auto grid max-w-2xl gap-4">
              <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <Primitive.Title className="text-3xl font-extrabold break-words">{store ?? t("inStore")}</Primitive.Title>
                  <p role="status" className="mt-0.5 text-lg text-hero-soft">{all ? t("allDone") : t("left", { done, total: items.length })}</p>
                </div>
                <Primitive.Close className="grid size-12 shrink-0 place-items-center rounded-full bg-card text-primary outline-hero-foreground!">
                  <X className="size-6" aria-hidden /><span className="sr-only">{t("endShopping")}</span>
                </Primitive.Close>
              </div>
              <div aria-hidden className="h-3 overflow-hidden rounded-full bg-hero-track">
                <div className="h-full rounded-full bg-action transition-[width]" style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
              </div>
            </div>
          </header>
          <ul className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-2.5 overflow-y-auto px-4 py-4">
            {sorted.map((item) => (
              <li key={item.id}>
                <label className="flex min-h-20 cursor-pointer items-center gap-4 rounded-lg bg-card py-2.5 pr-4 pl-3">
                  <Tile name={item.name} category={item.category} className={cn("size-15", item.done && "opacity-60")} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-xl leading-tight font-bold break-words", item.done && "text-muted-foreground line-through")}>{item.name}</span>
                    <span className="text-lg text-muted-foreground">{itemTotal(item)}</span>
                  </span>
                  <input type="checkbox" aria-label={item.name} className="tick size-10!" checked={item.done} onChange={(e) => actions.updateItem(item.id, { done: e.target.checked })} />
                </label>
              </li>
            ))}
          </ul>
          <footer className="shrink-0 rounded-t-xl bg-card px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-2xl gap-2.5">
              <Button variant={all ? "outline" : "action"} className="h-15 flex-1 text-lg font-bold" onClick={() => setPaying(true)}><ScanBarcode className="size-6!" aria-hidden />{t("payCard")}</Button>
              {all && <Button variant="action" className="h-15 flex-1 text-lg font-bold" onClick={() => { actions.removeItems(items.map((i) => i.id)); onClose(); }}><Check aria-hidden />{t("finish")}</Button>}
            </div>
          </footer>
          {paying && <CardPicker cards={cards} store={store} load={load} onClose={() => setPaying(false)} />}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
