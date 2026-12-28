"use client";

import { Minus, Plus, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RemoveUses } from "./remove-uses";
import { NativeSelect } from "@/components/ui/native-select";
import type { ItemActions } from "@/lib/item-actions";
import { isEmpty, type ListState } from "@/lib/list-sync";
import { categorySchema, type Category, type ListItem } from "@/lib/schemas";
import { totals } from "@/lib/shopping-list";
import { cn } from "@/lib/utils";

/** Seznam bez ohledu na to, odkud je: vlastní, sdílený i offline. */
export function ListBody({ title, level = 1, items, actions, state, note, empty }: {
  title: string; level?: 1 | 2; items: ListItem[]; actions: ItemActions; state?: ListState; note?: ReactNode; empty: ReactNode;
}) {
  const t = useTranslations();
  const [text, setText] = useState("");
  const [category, setCategory] = useState<Category>("other");
  const doneIds = items.filter((i) => i.done).map((i) => i.id);
  const done = doneIds.length;
  const Heading = level === 1 ? "h1" : "h2";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = text.trim();
    if (!name) return;
    actions.addItem({ name, category, quantity: 1, store: null });
    setText("");
  };

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <Heading>{title}</Heading>
        {items.length > 0 && <p role="status" className="text-lg">{t("list.left", { done, total: items.length })}</p>}
      </div>
      <p role="status" className="font-semibold empty:hidden">{state?.status === "offline" && t(isEmpty(state.outbox) ? "list.offline" : "list.pending")}</p>

      <form onSubmit={submit} className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-3 sm:grid-cols-[1fr_14rem_auto]">
        <label className="col-span-full grid gap-1 font-semibold sm:col-span-1">
          {t("list.newItem")}
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("list.placeholder")} maxLength={80} required className="font-normal" />
        </label>
        <label className="grid gap-1 font-semibold">
          {t("list.category")}
          <NativeSelect value={category} onChange={(e) => setCategory(categorySchema.parse(e.target.value))} className="font-normal">
            {categorySchema.options.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
          </NativeSelect>
        </label>
        <Button type="submit" className="self-end">{t("list.add")}</Button>
      </form>

      {note}

      {items.length === 0 ? empty : (
        <div className="grid gap-8">
          {categorySchema.options.map((c) => {
            const group = items.filter((i) => i.category === c);
            if (group.length === 0) return null;
            return (
              <section key={c}>
                <h2 className="border-b-4 border-rail pb-2 text-2xl">{t(`categories.${c}`)}</h2>
                <ul className="divide-y">{group.map((i) => <Row key={i.id} item={i} actions={actions} />)}</ul>
              </section>
            );
          })}
          {done > 0 && (
            <Button variant="outline" className="justify-self-start" onClick={() => actions.removeItems(doneIds)}>{t("list.clear")}</Button>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ item, actions: { updateItem, removeItems, removeUses } }: { item: ListItem; actions: ItemActions }) {
  const t = useTranslations("list");
  const unit = useTranslations("shop.unit");
  const format = useFormatter();
  const { name, uses } = item;
  const dishes = [...new Set(uses.map((u) => u.dish))];
  const [asking, setAsking] = useState(false);
  const amount = (u: { amount: number; unit: "g" | "ml" | "pcs" }) => unit(u.unit, { amount: format.number(u.amount, { maximumFractionDigits: 2 }) });
  return (
    <li className="flex items-center gap-1 py-1">
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={item.done}
          onChange={(e) => updateItem(item.id, { done: e.target.checked })}
          className="size-6 shrink-0 accent-primary"
        />
        <span className="grid min-w-0 gap-1.5 py-1.5">
          <span className={cn("text-lg break-words", item.done && "text-muted-foreground line-through")}>
            {name}{uses.length > 0 && <>, <span className="tabular-nums">{totals(uses).map(amount).join(" + ")}</span></>}
          </span>
          {uses.length > 0 && (
            <span className="flex flex-wrap gap-1.5">
              <span className="sr-only">{t("usedFor")}</span>
              {uses.map((u) => (
                <span key={`${u.dish}-${u.unit}`} className="rounded-sm bg-secondary px-2 py-0.5 break-words text-secondary-foreground">
                  {u.dish} <span className="font-semibold tabular-nums">{amount(u)}</span>
                </span>
              ))}
            </span>
          )}
        </span>
      </label>
      {uses.length === 0 && <>
      <Button
        variant="ghost" size="icon" aria-label={t("less", { name })}
        disabled={item.quantity <= 1}
        onClick={() => updateItem(item.id, { quantity: item.quantity - 1 })}
      ><Minus aria-hidden /></Button>
      <span className="min-w-10 text-center tabular-nums">{t("quantity", { count: item.quantity })}</span>
      <Button
        variant="ghost" size="icon" aria-label={t("more", { name })}
        disabled={item.quantity >= 99}
        onClick={() => updateItem(item.id, { quantity: item.quantity + 1 })}
      ><Plus aria-hidden /></Button>
      </>}
      <Button variant="ghost" size="icon" aria-label={t("remove", { name })} onClick={() => (dishes.length > 1 ? setAsking(true) : removeItems([item.id]))}>
        <X aria-hidden />
      </Button>
      {asking && (
        <RemoveUses
          name={name} total={totals(uses).map(amount).join(" + ")}
          dishes={dishes.map((dish) => ({ dish, amount: (all) => totals(uses.filter((u) => all.includes(u.dish))).map(amount).join(" + ") }))}
          onClose={() => setAsking(false)} onRemove={(chosen) => { setAsking(false); removeUses(item.id, chosen); }}
        />
      )}
    </li>
  );
}
