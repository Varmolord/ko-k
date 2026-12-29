"use client";

import { Check, Plus, ScanBarcode, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog as Primitive } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Tile } from "@/components/art";
import { NoticeBar } from "@/components/notice";
import { Button } from "@/components/ui/button";
import type { useListSteps } from "@/components/use-list-steps";
import { useMoney } from "@/components/use-money";
import { usePrices } from "@/components/use-prices";
import { useWakeLock } from "@/components/use-wake-lock";
import { useUserData } from "@/components/user-data";
import { CardPicker } from "@/features/wallet/show-code";
import type { CardCode } from "@/features/wallet/card-code";
import { basketTotal } from "@/lib/basket";
import type { WalletCard } from "@/lib/deals";
import type { ItemActions } from "@/lib/item-actions";
import { categorySchema, type ListItem } from "@/lib/schemas";
import { cardsForStore } from "@/lib/stores";
import { cn } from "@/lib/utils";
import { TickAll } from "./tick-all";
import { QuickAdd } from "./quick-add";
import { useAmounts } from "./use-amounts";
import { useBackToClose } from "./use-back-to-close";

/** Nákup v obchodě: velké řádky na jedno ťuknutí palcem a karta vždycky po ruce. */
export function StoreMode({ name, items, store, elsewhere, updateItem, steps, load, onClose, onFinish, addDialog }: {
  /** Který seznam to je. Offline jich na stránce může být víc. */
  name: string;
  items: ListItem[]; store: string | null;
  /** Kolik věcí je zapsaných pro jiný obchod. */
  elsewhere: number; updateItem: ItemActions["updateItem"]; steps: ReturnType<typeof useListSteps>; load?: Parameters<typeof CardCode>[0]["load"]; onClose: () => void;
  /** Konec nákupu, po zavření se zeptá na útratu. */
  onFinish: () => void;
  /** Celá nabídka přidávání. Sdílený seznam a offline stránka mají jen pole. */
  addDialog?: (props: { store: string | null; open: boolean; onOpenChange: (open: boolean) => void }) => ReactNode;
}) {
  const t = useTranslations("list");
  const comfort = useTranslations("comfort");
  const { itemTotal } = useAmounts();
  const money = useMoney();
  const { wallet } = useUserData();
  const [paying, setPaying] = useState(false);
  const [adding, setAdding] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  /** Co tu bylo při otevření, ať přidanou věc umíme ukázat. */
  const seen = useRef(new Set(items.map((i) => i.id)));
  useWakeLock();
  const leave = useBackToClose(name, () => {
    if (paying) setPaying(false);
    else if (adding) setAdding(false);
    else {
      onClose();
      return true;
    }
    return false;
  });
  useEffect(() => {
    const fresh = items.find((i) => !seen.current.has(i.id));
    for (const i of items) seen.current.add(i.id);
    if (fresh) list.current?.querySelector(`[data-item="${fresh.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [items]);
  const cards = wallet.filter((i): i is WalletCard => i.kind === "card");
  /** Karta obchodu, kde člověk právě je. */
  const own = store ? cardsForStore(cards, store)[0] : undefined;
  const done = items.filter((i) => i.done).length;
  const cart = basketTotal(items.filter((i) => i.done), usePrices(store));
  // Pořadí se při odškrtnutí nemění, aby řádky neuskakovaly pod prstem.
  const sorted = categorySchema.options.flatMap((c) => items.filter((i) => i.category === c));
  const all = items.length > 0 && done === items.length;

  return (
    <Primitive.Root open onOpenChange={(open) => !open && leave(onClose)}>
      <Primitive.Portal>
        <Primitive.Content aria-describedby={undefined} tabIndex={-1} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }} className="fixed inset-0 z-45 flex flex-col bg-background outline-none">
          <header className="shrink-0 rounded-b-xl bg-hero px-5 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-5 text-hero-foreground short:pt-[calc(0.5rem+env(safe-area-inset-top))] short:pb-3">
            <div className="mx-auto grid max-w-2xl gap-4 short:max-w-5xl short:gap-2 lg:max-w-5xl">
              <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1 short:flex short:items-baseline short:gap-4">
                  <Primitive.Title className="text-3xl font-extrabold break-words short:text-2xl">{store ?? t("inStore")}</Primitive.Title>
                  <p role="status" className="mt-0.5 text-lg text-hero-soft">{all ? t("allDone") : t("left", { done, total: items.length })}{cart.sum > 0 && <>, {t(cart.missing ? "cartPart" : "cart", { price: money(cart.sum) })}</>}</p>
                </div>
                <Primitive.Close className="grid size-12 shrink-0 place-items-center rounded-full bg-card text-primary outline-hero-foreground!">
                  <X className="size-6" aria-hidden /><span className="sr-only">{t("endShopping")}</span>
                </Primitive.Close>
              </div>
              <div aria-hidden className="h-3 overflow-hidden rounded-full bg-hero-track short:h-2">
                <div className="h-full rounded-full bg-action transition-[width]" style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
              </div>
            </div>
          </header>
          {addDialog?.({ store, open: adding, onOpenChange: setAdding })}
          {adding && !addDialog && (
            <div className="mx-auto w-full max-w-2xl shrink-0 px-4 pt-4 lg:max-w-5xl">
              <QuickAdd label={comfort("store.label")} placeholder={comfort("store.label")} store={store} autoFocus onAdd={steps.add} />
            </div>
          )}
          {items.length === 0 && <p className="px-6 pt-8 text-center text-lg">{comfort("store.empty")}</p>}
          {items.length > 0 && <div className="mx-auto w-full max-w-2xl shrink-0 px-5 pt-3 short:max-w-5xl lg:max-w-5xl"><TickAll items={items} steps={steps} /></div>}
          <ul ref={list} className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-2.5 overflow-y-auto px-4 py-4 short:max-w-5xl short:sm:grid-cols-2 lg:max-w-5xl lg:grid-cols-2">
            {sorted.map((item) => (
              <li key={item.id} data-item={item.id}>
                <label className={cn("flex h-full min-h-20 cursor-pointer items-center gap-4 rounded-lg bg-card py-2.5 pr-4 pl-3 transition-colors max-[24rem]:gap-3", item.done && "in-cart outline-2 -outline-offset-2 outline-positive")}>
                  <Tile name={item.name} category={item.category} className={cn("size-15 max-[24rem]:size-12", item.done && "opacity-70")} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-xl leading-tight font-bold break-words", item.done && "line-through decoration-positive decoration-3")}>{item.name}</span>
                    <span className="text-lg text-muted-foreground">{itemTotal(item)}{item.done && <>, <strong className="text-positive">{t("inCart")}</strong></>}</span>
                  </span>
                  <input type="checkbox" aria-label={item.name} className="tick tick-done size-10!" checked={item.done} onChange={(e) => updateItem(item.id, { done: e.target.checked })} />
                </label>
              </li>
            ))}
            {elsewhere > 0 && <li className="px-2 py-1 text-muted-foreground lg:col-span-2">{t("elsewhere", { count: elsewhere })}</li>}
          </ul>
          <footer className="shrink-0 rounded-t-xl bg-card px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] short:pt-2 short:pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
            <div className="mx-auto max-w-2xl lg:max-w-5xl [&:has(button)]:mb-3"><NoticeBar inline /></div>
            <div className="mx-auto flex max-w-2xl gap-2.5 short:max-w-5xl lg:max-w-5xl">
              <Button variant="secondary" aria-pressed={addDialog ? undefined : adding} aria-label={comfort("store.add")} className="size-15 shrink-0 p-0 short:size-12" onClick={() => setAdding(!adding)}><Plus className={cn("size-7! transition-transform", adding && !addDialog && "rotate-45")} strokeWidth={2.75} aria-hidden /></Button>
              <Button variant={all ? "outline" : "action"} className="h-15 min-w-0 flex-1 short:h-12 px-3 text-lg leading-tight font-bold whitespace-normal" onClick={() => setPaying(true)}><ScanBarcode className="size-6!" aria-hidden /><span className="line-clamp-2 min-w-0 break-words">{own ? t("storeCard", { name: own.name }) : t("payCard")}</span></Button>
              {items.length > 0 && <Button variant={all ? "action" : "secondary"} className="h-15 min-w-0 flex-1 short:h-12 px-3 text-lg leading-tight font-bold whitespace-normal" onClick={() => leave(() => { onClose(); onFinish(); })}><Check aria-hidden />{t("finish")}</Button>}
            </div>
          </footer>
          {paying && <CardPicker cards={cards} store={store} load={load} onClose={() => setPaying(false)} />}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
