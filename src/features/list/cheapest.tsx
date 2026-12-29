"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useMemo } from "react";
import { useMoney } from "@/components/use-money";
import { usePurchases } from "@/components/use-prices";
import { useUserData } from "@/components/user-data";
import { compareStores, pricesByStore } from "@/lib/basket";
import type { ListItem } from "@/lib/schemas";
import { cn } from "@/lib/utils";

/** Kde seznam vyjde nejlevněji podle cen z vlastních nákupů. Ukáže se, až je co porovnávat. */
export function Cheapest({ items }: { items: ListItem[] }) {
  const t = useTranslations("cheapest");
  const format = useFormatter();
  const money = useMoney();
  const { today } = useUserData();
  const purchases = usePurchases();
  const result = useMemo(() => compareStores(items, pricesByStore(purchases, today)), [items, purchases, today]);
  if (!result) return null;
  const [best, ...rest] = result.stores;
  const same = rest[0]!.sum === best!.sum;
  return (
    <section className="grid gap-2 rounded-xl bg-card p-5">
      <h2 className="text-lg">{same ? t("same") : t("title", { store: best!.store })}</h2>
      <ul className="grid gap-1.5">
        {result.stores.map(({ store, sum }, i) => (
          <li key={store} className={cn("flex items-baseline justify-between gap-4", i === 0 && !same && "text-lg font-bold")}>
            <span className="min-w-0 break-words">{store}</span>
            <span className="shrink-0 tabular-nums">{money(sum)}{sum > best!.sum && <span className="font-normal text-muted-foreground"> ({t("more", { price: money(Math.round((sum - best!.sum) * 100) / 100) })})</span>}</span>
          </li>
        ))}
      </ul>
      <p className="text-[0.9375rem] text-muted-foreground">{t("note", { compared: result.compared, total: result.total, date: format.dateTime(new Date(`${result.oldest}T12:00:00Z`), { day: "numeric", month: "numeric", year: "numeric" }) })}</p>
    </section>
  );
}
