"use client";

import { Minus, Plus, Tag, X } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { useDiscountText } from "@/components/discount-value";
import { useSampleState } from "@/components/sample-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useUserData } from "@/components/user-data";
import { sampleCards } from "@/data/samples";
import { couponStatus } from "@/lib/coupons";
import { categorySchema, storeSchema, type Category, type ListItem } from "@/lib/schemas";
import { totals } from "@/lib/shopping-list";
import { cn } from "@/lib/utils";

export function ListView() {
  const t = useTranslations();
  const { ready, data: { items }, addItem, removeItems } = useUserData();
  const [text, setText] = useState("");
  const [category, setCategory] = useState<Category>("other");
  const doneIds = items.filter((i) => i.done).map((i) => i.id);
  const done = doneIds.length;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = text.trim();
    if (!name) return;
    addItem({ name, category, quantity: 1, store: null });
    setText("");
  };

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h1>{t("list.title")}</h1>
        {items.length > 0 && <p role="status" className="text-lg">{t("list.left", { done, total: items.length })}</p>}
      </div>

      <form onSubmit={submit} className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-3 sm:grid-cols-[1fr_14rem_auto]">
        <label className="col-span-full grid gap-1 font-semibold sm:col-span-1">
          {t("list.newItem")}
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("list.placeholder")}
            maxLength={80}
            required
            className="font-normal"
          />
        </label>
        <label className="grid gap-1 font-semibold">
          {t("list.category")}
          <NativeSelect
            value={category}
            onChange={(e) => setCategory(categorySchema.parse(e.target.value))}
            className="font-normal"
          >
            {categorySchema.options.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
          </NativeSelect>
        </label>
        <Button type="submit" className="self-end">{t("list.add")}</Button>
      </form>

      <StoreHints items={items} />

      {!ready ? null : items.length === 0 ? (
        <div className="grid justify-items-start gap-3">
          <h2>{t("list.empty")}</h2>
          <p>{t("list.emptyText")}</p>
          <Button asChild variant="outline"><Link href="/nakoupit">{t("list.suggest")}</Link></Button>
        </div>
      ) : (
        <div className="grid gap-8">
          {categorySchema.options.map((c) => {
            const group = items.filter((i) => i.category === c);
            if (group.length === 0) return null;
            return (
              <section key={c}>
                <h2 className="border-b-4 border-rail pb-2 text-2xl">{t(`categories.${c}`)}</h2>
                <ul className="divide-y">{group.map((i) => <Row key={i.id} item={i} />)}</ul>
              </section>
            );
          })}
          {done > 0 && (
            <Button variant="outline" className="justify-self-start" onClick={() => removeItems(doneIds)}>{t("list.clear")}</Button>
          )}
        </div>
      )}
    </div>
  );
}

/** U obchodů, kde je co koupit, připomene platnou slevu a věrnostní kartu. */
function StoreHints({ items }: { items: ListItem[] }) {
  const t = useTranslations();
  const format = useFormatter();
  const discountText = useDiscountText();
  const { coupons, today } = useSampleState();
  const stores = [...new Set(items.filter((i) => !i.done).flatMap((i) => storeSchema.safeParse(i.store).data ?? []))];
  const hints = stores.flatMap((store) => {
    const deals = coupons
      .filter((c) => c.store === store && ["active", "expiring"].includes(couponStatus(c, today)))
      .map((c) => t("list.deal", { discount: discountText(c.discount) }));
    if (sampleCards.some((c) => c.store === store)) deals.push(t("list.card"));
    return deals.length ? [{ store, deals }] : [];
  });
  if (hints.length === 0) return null;
  return (
    <div className="flex items-start gap-3 rounded-sm bg-paper-sale px-4 py-3 text-paper-ink">
      <Tag className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>
        {hints.map(({ store, deals }) => (
          <p key={store}>{t("list.hint", { store: t(`samples.stores.${store}`), deals: format.list(deals) })}</p>
        ))}
        <Link href="/penezenka" className="font-semibold underline underline-offset-4 outline-paper-ink!">
          {t("list.openWallet")}
        </Link>
      </div>
    </div>
  );
}

function Row({ item }: { item: ListItem }) {
  const t = useTranslations("list");
  const unit = useTranslations("shop.unit");
  const format = useFormatter();
  const { updateItem, removeItems } = useUserData();
  const { name, uses } = item;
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
      <Button variant="ghost" size="icon" aria-label={t("remove", { name })} onClick={() => removeItems([item.id])}>
        <X aria-hidden />
      </Button>
    </li>
  );
}
