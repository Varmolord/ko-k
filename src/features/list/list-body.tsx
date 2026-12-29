"use client";

import { Minus, Plus, Store, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent, type ReactNode } from "react";
import { Tile } from "@/components/art";
import { useDiscountText } from "@/components/discount-value";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { CardCode } from "@/features/wallet/card-code";
import { categoryFor } from "@/lib/art";
import { couponFits, sameStore, type WalletCoupon } from "@/lib/deals";
import type { ItemActions } from "@/lib/item-actions";
import { isEmpty, type ListState } from "@/lib/list-sync";
import { categorySchema, type Category, type ListItem } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { RemoveUses } from "./remove-uses";
import { StoreMode } from "./store-mode";
import { useAmounts } from "./use-amounts";

/** Seznam bez ohledu na to, odkud je: vlastní, sdílený i offline. */
export function ListBody({ title, level = 1, items, actions, state, note, empty, action, coupons = [], shopping = false, onShoppingEnd, load }: {
  title: string; level?: 1 | 2; items: ListItem[]; actions: ItemActions; state?: ListState; note?: ReactNode; empty: ReactNode;
  /** Tlačítko vedle nadpisu. */
  action?: ReactNode;
  /** Platné slevy z peněženky, ukážou se u položek, na které sedí. */
  coupons?: WalletCoupon[];
  /** Otevřít rovnou nákup v obchodě. */
  shopping?: boolean; onShoppingEnd?: () => void;
  load?: Parameters<typeof CardCode>[0]["load"];
}) {
  const t = useTranslations();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Category>("other");
  const [store, setStore] = useState<string | null>(null);
  const [inStore, setInStore] = useState(shopping);
  const Heading = level === 1 ? "h1" : "h2";
  const name = text.trim();
  const known = categoryFor(name);

  const stores = items.reduce<string[]>((all, i) => (i.store && !all.some((s) => sameStore(s, i.store!)) ? [...all, i.store] : all), []);
  // Obchod mohl ze seznamu mezitím zmizet.
  const current = store && stores.includes(store) ? store : null;
  const shown = current ? items.filter((i) => i.store && sameStore(i.store, current)) : items;
  const doneIds = shown.filter((i) => i.done).map((i) => i.id);
  const done = doneIds.length;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name) return;
    actions.addItem({ name, category: known ?? picked, quantity: 1, store: current });
    setText("");
    setPicked("other");
  };

  return (
    <div className="grid gap-5">
      <div>
        <div className="flex items-center justify-between gap-4">
          <Heading className="min-w-0">{title}</Heading>
          {action}
        </div>
        {shown.length > 0 && <p role="status" className="mt-1 text-muted-foreground">{t("list.left", { done, total: shown.length })}</p>}
      </div>
      <p role="status" className="rounded-md bg-secondary px-4 py-3 font-semibold empty:hidden">{state?.status === "offline" && t(isEmpty(state.outbox) ? "list.offline" : "list.pending")}</p>

      <form onSubmit={submit} className="grid gap-2.5 lg:max-w-2xl">
        <div className="relative">
          <Input value={text} onChange={(e) => setText(e.target.value)} aria-label={t("list.newItem")} placeholder={t("list.placeholder")} maxLength={80} required className="h-14 pr-32" />
          <Button type="submit" className="absolute top-1.5 right-1.5 h-11">{t("list.add")}</Button>
        </div>
        {/* Oddělení poznáme z názvu. Ptáme se, jen když to nejde. */}
        {name.length > 2 && !known && (
          <label className="flex items-center gap-3 pl-2 font-semibold">
            {t("list.category")}
            <span className="flex-1">
              <NativeSelect value={picked} onChange={(e) => setPicked(categorySchema.parse(e.target.value))} className="font-normal">
                {categorySchema.options.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
              </NativeSelect>
            </span>
          </label>
        )}
      </form>

      {stores.length > 0 && (
        <fieldset className="-mx-4 min-w-0 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
          <legend className="sr-only">{t("list.store")}</legend>
          <div className="flex gap-2 whitespace-nowrap">
            <Choice type="radio" name={`store-${title}`} checked={!current} onChange={() => setStore(null)}>{t("list.allStores")}</Choice>
            {stores.map((s) => <Choice key={s} type="radio" name={`store-${title}`} checked={current === s} onChange={() => setStore(s)}>{s}</Choice>)}
          </div>
        </fieldset>
      )}
      {shown.length > done && (
        <Button className="h-14 text-lg font-bold lg:max-w-2xl" onClick={() => setInStore(true)}><Store aria-hidden />{t("list.go")}</Button>
      )}

      {items.length === 0 ? empty : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {categorySchema.options.map((c) => {
            const group = shown.filter((i) => i.category === c);
            if (group.length === 0) return null;
            return (
              <section key={c} className="grid gap-2">
                <h2 className="text-lg">{t(`categories.${c}`)}</h2>
                <ul className="rounded-lg bg-card py-1">
                  {group.map((i) => <Row key={i.id} item={i} actions={actions} coupon={i.done ? undefined : coupons.find((k) => couponFits(k, i))} />)}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {done > 0 && <Button variant="outline" className="justify-self-start" onClick={() => actions.removeItems(doneIds)}>{t("list.clear")}</Button>}
      {note}

      {inStore && shown.length > 0 && (
        <StoreMode items={shown} store={current} actions={actions} load={load} onClose={() => { setInStore(false); onShoppingEnd?.(); }} />
      )}
    </div>
  );
}

function Row({ item, coupon, actions: { updateItem, removeItems, removeUses } }: { item: ListItem; coupon: WalletCoupon | undefined; actions: ItemActions }) {
  const t = useTranslations("list");
  const { amount, total } = useAmounts();
  const discountText = useDiscountText();
  const { name, uses } = item;
  const dishes = [...new Set(uses.map((u) => u.dish))];
  const [asking, setAsking] = useState(false);
  const step = "grid size-8 place-items-center rounded-full disabled:opacity-40 hover:bg-card";
  return (
    <li className="flex items-center gap-1 py-1.5 pr-1 pl-3">
      <label className={cn("flex min-h-12 shrink-0 cursor-pointer items-center gap-3", item.done && "opacity-70")}>
        <input type="checkbox" aria-label={name} checked={item.done} onChange={(e) => updateItem(item.id, { done: e.target.checked })} className="tick" />
        <Tile name={name} category={item.category} />
      </label>
      <div className="grid min-w-0 flex-1 gap-1.5 py-1 pl-2">
        <p className={cn("leading-snug font-semibold break-words", item.done && "text-muted-foreground line-through")}>
          {name}{uses.length > 0 && <>, <span className="font-medium text-muted-foreground tabular-nums">{total(uses)}</span></>}
        </p>
        <div className="flex flex-wrap items-center gap-1.5 text-[0.9375rem] leading-tight">
          {uses.length === 0 && (
            <span className="flex items-center rounded-full bg-secondary">
              <button type="button" className={step} aria-label={t("less", { name })} disabled={item.quantity <= 1} onClick={() => updateItem(item.id, { quantity: item.quantity - 1 })}><Minus className="size-4" aria-hidden /></button>
              <span className="min-w-7 text-center font-semibold tabular-nums">{t("quantity", { count: item.quantity })}</span>
              <button type="button" className={step} aria-label={t("more", { name })} disabled={item.quantity >= 99} onClick={() => updateItem(item.id, { quantity: item.quantity + 1 })}><Plus className="size-4" aria-hidden /></button>
            </span>
          )}
          {coupon && <span className="rounded-full bg-deal px-3 py-1 font-semibold break-words text-deal-foreground">{t("itemDeal", { store: coupon.store, discount: discountText(coupon.discount) })}</span>}
          {uses.length > 0 && <span className="sr-only">{t("usedFor")}</span>}
          {uses.map((u) => (
            <span key={`${u.dish}-${u.unit}`} className="rounded-full bg-secondary px-3 py-1 font-semibold break-words text-secondary-foreground">
              {u.dish} <span className="tabular-nums">{amount(u)}</span>
            </span>
          ))}
        </div>
      </div>
      <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={t("remove", { name })} onClick={() => (dishes.length > 1 ? setAsking(true) : removeItems([item.id]))}>
        <X aria-hidden />
      </Button>
      {asking && (
        <RemoveUses
          name={name} category={item.category} total={total(uses)}
          dishes={dishes.map((dish) => ({ dish, amount: (all) => total(uses.filter((u) => all.includes(u.dish))) }))}
          onClose={() => setAsking(false)} onRemove={(chosen) => { setAsking(false); removeUses(item.id, chosen); }}
        />
      )}
    </li>
  );
}
