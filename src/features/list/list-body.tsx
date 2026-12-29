"use client";

import { Pencil, Store, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Tile } from "@/components/art";
import { useMoney } from "@/components/use-money";
import { usePrices } from "@/components/use-prices";
import { notice } from "@/components/notice";
import { useDiscountText } from "@/components/discount-value";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { useListSteps } from "@/components/use-list-steps";
import type { CardCode } from "@/features/wallet/card-code";
import { couponFits, sameStore, type WalletCoupon } from "@/lib/deals";
import type { ItemActions } from "@/lib/item-actions";
import { isEmpty, type ListState } from "@/lib/list-sync";
import { categorySchema, type ListItem } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { basketTotal, linePrice } from "@/lib/basket";
import { EditItem } from "./edit-item";
import { FinishDialog } from "./finish-dialog";
import { QuickAdd } from "./quick-add";
import { RemoveUses } from "./remove-uses";
import { Stepper } from "./stepper";
import { StoreMode } from "./store-mode";
import { StorePicker } from "./store-picker";
import { TickAll } from "./tick-all";
import { useAmounts } from "./use-amounts";
import { shopStore, wasOpen } from "./use-back-to-close";

/** Seznam bez ohledu na to, odkud je: vlastní, sdílený i offline. */
export function ListBody({ title, level = 1, items, actions, state, note, lead, below, adder, empty, action, heading, listName = null, lists, coupons = [], shopping = false, onShoppingEnd, load }: {
  title: string; level?: 1 | 2; items: ListItem[]; actions: ItemActions; state?: ListState; note?: ReactNode; lead?: ReactNode; /** Odkaz pod nadpisem. */ below?: ReactNode;
  /** Vlastní způsob přidávání místo pole. Dostane vybraný obchod. */
  adder?: { button: (store: string | null) => ReactNode; dialog: NonNullable<Parameters<typeof StoreMode>[0]["addDialog"]> }; empty: ReactNode;
  /** Tlačítka vedle nadpisu. */
  action?: ReactNode;
  /** Vlastní nadpis místo obyčejného `title`. */
  heading?: ReactNode;
  /** Pod jakým jménem nákup zapsat do historie. null = hlavní seznam. */
  listName?: string | null;
  /** Seznamy, mezi kterými jde věci přesouvat. */
  lists?: Parameters<typeof EditItem>[0]["lists"];
  /** Platné slevy z peněženky, ukážou se u položek, na které sedí. */
  coupons?: WalletCoupon[];
  /** Otevřít rovnou nákup v obchodě. */
  shopping?: boolean; onShoppingEnd?: () => void;
  load?: Parameters<typeof CardCode>[0]["load"];
}) {
  const t = useTranslations();
  const steps = useListSteps(actions);
  const [store, setStore] = useState<string | null>(null);
  const [inStore, setInStore] = useState(() => wasOpen(title));
  /** Vybírá se obchod, kam člověk jde. */
  const [picking, setPicking] = useState(() => shopping && items.length > 0 && !wasOpen(title));
  /** Kde se nakupuje. null = bez výběru. */
  const [shop, setShop] = useState(() => (wasOpen(title) ? shopStore.get() : null));
  /** Dokončuje se nákup z tohohle obchodu, false = nedokončuje. */
  const [finishing, setFinishing] = useState<string | null | false>(false);
  const prices = usePrices();
  const money = useMoney();
  const Heading = level === 1 ? "h1" : "h2";

  const stores = items.reduce<string[]>((all, i) => (i.store && !all.some((s) => sameStore(s, i.store!)) ? [...all, i.store] : all), []);
  // Obchod mohl ze seznamu mezitím zmizet.
  const current = store && stores.includes(store) ? store : null;
  // Co jde koupit kdekoli, patří i do nákupu v tomhle obchodě.
  const inside = (where: string | null) => (where ? items.filter((i) => !i.store || sameStore(i.store, where)) : items);
  const shown = inside(current);
  const go = (where: string | null) => {
    setShop(where);
    shopStore.set(where);
    setPicking(false);
    setInStore(true);
  };
  const finished = finishing === false ? [] : inside(finishing);
  const bought = shown.filter((i) => i.done);
  const done = bought.length;
  const total = basketTotal(shown, prices);

  return (
    <div className="grid gap-5">
      <div>
        <div className="flex items-center justify-between gap-4">
          {heading ?? <Heading className="min-w-0">{title}</Heading>}
          {action}
        </div>
        {shown.length > 0 && <p role="status" className="mt-1 text-muted-foreground">{t("list.left", { done, total: shown.length })}</p>}
        {shown.length > 0 && (
          <p className="text-muted-foreground">
            {total.missing === shown.length ? t("price.hint") : (
              <><strong className="text-foreground">{t(total.missing ? "price.part" : "price.total", { price: money(total.sum) })}</strong>{total.missing > 0 && <>, {t("price.missing", { count: total.missing })}</>}{total.remembered && <>. {t("price.remembered")}</>}</>
            )}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-5">
          {below}
          {shown.length > 0 && <TickAll items={shown} steps={steps} />}
        </div>
      </div>
      <p role="status" className="rounded-md bg-secondary px-4 py-3 font-semibold empty:hidden">{state?.status === "offline" && t(isEmpty(state.outbox) ? "list.offline" : "list.pending")}</p>

      <div className={cn("items-start gap-5", adder ? "flex flex-wrap gap-3 *:[button]:flex-auto sm:*:[button]:flex-none" : "grid lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-4")}>
        {adder ? adder.button(current) : <QuickAdd label={t("list.newItem")} placeholder={t("list.placeholder")} store={current} askCategory onAdd={steps.add} className={shown.length > done ? undefined : "lg:col-span-2"} />}
        {stores.length > 0 && (
          <fieldset className={cn("-mx-4 min-w-0 overflow-x-auto px-4 py-1 lg:col-span-2 [scrollbar-width:none]", adder && "order-last basis-full")}>
            <legend className="sr-only">{t("list.store")}</legend>
            <div className="flex gap-2 *:max-w-none *:shrink-0">
              <Choice type="radio" name={`store-${title}`} checked={!current} onChange={() => setStore(null)}>{t("list.allStores")}</Choice>
              {stores.map((s) => <Choice key={s} type="radio" name={`store-${title}`} checked={current === s} onChange={() => setStore(s)}>{s}</Choice>)}
            </div>
          </fieldset>
        )}
        {shown.length > done && (
          <Button className="h-14 text-lg font-bold lg:col-start-2 lg:row-start-1 lg:px-10" onClick={() => (current ? go(current) : setPicking(true))}><Store aria-hidden />{t("list.go")}</Button>
        )}
      </div>

      {lead}
      {items.length === 0 ? empty : (
        <div className="grid items-start gap-5 lg:grid-cols-2 2xl:grid-cols-3">
          {categorySchema.options.map((c) => {
            const group = shown.filter((i) => i.category === c);
            if (group.length === 0) return null;
            return (
              <section key={c} className="grid gap-2">
                <h2 className="text-lg">{t(`categories.${c}`)}</h2>
                <ul className="overflow-hidden rounded-lg bg-card py-1">
                  {group.map((i) => <Row key={i.id} item={i} steps={steps} updateItem={actions.updateItem} stores={stores} lists={lists} price={linePrice(i, prices)} showStore={!current} coupon={i.done ? undefined : coupons.find((k) => couponFits(k, i))} />)}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {done > 0 && <Button variant="outline" className="justify-self-start" onClick={() => setFinishing(current)}>{t("finish.open", { count: done })}</Button>}
      {note}

      {inStore && (
        <StoreMode name={title} items={inside(shop)} elsewhere={items.length - inside(shop).length} store={shop} updateItem={actions.updateItem} steps={steps} load={load} onClose={() => { setInStore(false); onShoppingEnd?.(); }} onFinish={() => setFinishing(shop)} addDialog={adder?.dialog} />
      )}
      {picking && <StorePicker stores={stores} onPick={go} onClose={() => { setPicking(false); onShoppingEnd?.(); }} />}
      {finishing !== false && finished.length > 0 && <FinishDialog items={finished} listName={listName} store={finishing} stores={stores} removeItems={actions.removeItems} onClose={() => setFinishing(false)} />}
    </div>
  );
}

function Row({ item, coupon, stores, lists, price, showStore, updateItem, steps }: {
  item: ListItem; coupon: WalletCoupon | undefined; stores: string[]; lists: Parameters<typeof EditItem>[0]["lists"]; price: ReturnType<typeof linePrice>; showStore: boolean; updateItem: ItemActions["updateItem"]; steps: ReturnType<typeof useListSteps>;
}) {
  const t = useTranslations("list");
  const { amount, total } = useAmounts();
  const discountText = useDiscountText();
  const comfort = useTranslations("comfort");
  const priceText = useTranslations("price");
  const money = useMoney();
  const { name, uses } = item;
  const dishes = [...new Set(uses.map((u) => u.dish))];
  const [open, setOpen] = useState<"edit" | "remove" | null>(null);
  return (
    <li className={cn("flex items-center gap-1 py-1.5 pr-1 pl-3 transition-colors max-[24rem]:pl-2", item.done && "in-cart")}>
      <label className="flex min-h-12 shrink-0 cursor-pointer items-center gap-3 max-[24rem]:gap-2">
        <input type="checkbox" aria-label={name} checked={item.done} onChange={(e) => updateItem(item.id, { done: e.target.checked })} className="tick tick-done" />
        <Tile name={name} category={item.category} className={cn("max-[24rem]:size-10", item.done && "opacity-70")} />
      </label>
      <div className="grid min-w-0 flex-1 pl-2">
        <button type="button" onClick={() => setOpen("edit")} className="flex min-h-11 items-center gap-2 text-left leading-snug font-semibold">
          <span className="min-w-0 break-words">
            <span className={item.done ? "line-through decoration-positive decoration-2" : undefined}>{name}</span>{uses.length > 0 && <>, <span className="font-medium text-muted-foreground tabular-nums">{total(uses)}</span></>}
          </span>
          <Pencil className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /><span className="sr-only">, {comfort("edit.open")}</span>
        </button>
        <div className="flex flex-wrap items-center gap-1.5 text-[0.9375rem] leading-tight not-empty:pb-1">
          {uses.length === 0 && !item.done && <Stepper name={name} value={item.quantity} onChange={(quantity) => updateItem(item.id, { quantity })} />}
          {uses.length === 0 && item.done && item.quantity > 1 && <span className="text-muted-foreground">{t("quantity", { count: item.quantity })}</span>}
          {price && <span className="px-1 font-medium text-muted-foreground tabular-nums">{price.remembered ? priceText("last", { price: money(price.value) }) : money(price.value)}</span>}
          {showStore && item.store && !coupon && <span className="max-w-full rounded-[14px] border-2 border-secondary px-2.5 py-0.5 font-medium break-words">{item.store}</span>}
          {coupon && <span className="max-w-full rounded-[14px] bg-deal px-3 py-1 font-semibold break-words text-deal-foreground">{t("itemDeal", { store: coupon.store, discount: discountText(coupon.discount) })}</span>}
          {uses.length > 0 && <span className="sr-only">{t("usedFor")}</span>}
          {uses.map((u) => (
            <span key={`${u.dish}-${u.unit}`} className="max-w-full rounded-[14px] bg-secondary px-3 py-1 font-semibold break-words text-secondary-foreground">
              {u.dish} <span className="tabular-nums">{amount(u)}</span>
            </span>
          ))}
        </div>
      </div>
      <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={t("remove", { name })} onClick={() => (dishes.length > 1 ? setOpen("remove") : steps.remove([item]))}>
        <X aria-hidden />
      </Button>
      {open === "edit" && <EditItem
        item={item} stores={stores} lists={lists}
        onSave={(patch) => {
          updateItem(item.id, patch);
          if (patch.listId !== undefined) notice.show(priceText("moved", { name, list: lists?.find((l) => l.id === patch.listId)?.name ?? "" }), { label: comfort("undo"), run: () => updateItem(item.id, { listId: item.listId }) });
        }} onClose={() => setOpen(null)} />}
      {open === "remove" && (
        <RemoveUses
          name={name} category={item.category} total={total(uses)}
          dishes={dishes.map((dish) => ({ dish, amount: (all) => total(uses.filter((u) => all.includes(u.dish))) }))}
          onClose={() => setOpen(null)} onRemove={(chosen) => { setOpen(null); steps.removeUses(item, chosen); }}
        />
      )}
    </li>
  );
}
