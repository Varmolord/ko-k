"use client";

import { ChevronRight, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Tile } from "@/components/art";
import { Empty } from "@/components/empty";
import { Button } from "@/components/ui/button";
import { CheckRow } from "@/components/ui/check-row";
import { useMoney } from "@/components/use-money";
import { usePurchases } from "@/components/use-prices";
import { useUserData } from "@/components/user-data";
import { monthSpending, newestFirst } from "@/lib/basket";
import { purchaseLog } from "@/lib/purchase-log";
import { restock } from "@/lib/restock";
import type { Purchase } from "@/lib/schemas";
import { PurchaseDialog } from "./purchase-dialog";

/** Poledne UTC je v Česku pořád stejný den. */
export const asDate = (day: string) => new Date(`${day}T12:00:00Z`);

/** Dokončené nákupy po měsících, s útratou a cestou, jak je zopakovat. */
export function HistoryView() {
  const t = useTranslations("history");
  const format = useFormatter();
  const money = useMoney();
  const { ready, today, account, data: { profile } } = useUserData();
  const purchases = usePurchases();
  const reminder = useSyncExternalStore(restock.subscribe, restock.get, restock.getServer);
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    void purchaseLog.sync();
  }, []);
  if (!ready) return <h1>{t("title")}</h1>;

  const sorted = newestFirst(purchases);
  const months = [...new Set(sorted.map((p) => p.date.slice(0, 7)))];
  const now = monthSpending(purchases, today.slice(0, 7));
  const budget = profile.monthlyBudget;
  const shown = purchases.find((p) => p.id === open);
  const name = (p: Purchase) => p.store ?? p.list ?? t("purchase");

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1>{t("title")}</h1>
        <Button asChild className="h-13 font-bold"><Link href="/uctenka"><ReceiptText aria-hidden />{t("receipt")}</Link></Button>
      </div>
      {purchases.length === 0 ? (
        <Empty title={t("empty")} text={t("emptyText")}><Button asChild><Link href="/seznam">{t("toList")}</Link></Button></Empty>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-x-8">
          <section className="grid gap-2 rounded-xl bg-hero p-5.5 text-hero-foreground lg:order-2">
            <h2 className="font-sans text-base font-semibold tracking-normal text-hero-soft">{t("thisMonth")}</h2>
            <p className="font-display text-4xl leading-none font-extrabold tracking-tight">{money(now.paid)}</p>
            {budget !== null && budget > 0 && (
              <>
                <div aria-hidden className="mt-1 h-3 overflow-hidden rounded-full bg-hero-track"><div className="h-full rounded-full bg-action" style={{ width: `${Math.min(100, (now.paid / budget) * 100)}%` }} /></div>
                <p>{now.paid > budget ? t("over", { price: money(now.paid - budget), budget: money(budget) }) : t("remaining", { price: money(budget - now.paid), budget: money(budget) })}</p>
              </>
            )}
            {now.missing > 0 && <p className="text-hero-soft">{t("missing", { count: now.missing })}</p>}
          </section>
          <div className="grid gap-6">
            {months.map((month) => {
              const { paid } = monthSpending(purchases, month);
              return (
                <section key={month} className="grid gap-2">
                  <div className="flex items-baseline justify-between gap-4">
                    <h2 className="text-lg first-letter:uppercase">{format.dateTime(asDate(`${month}-15`), { month: "long", year: "numeric" })}</h2>
                    {paid > 0 && <p className="font-semibold tabular-nums">{money(paid)}</p>}
                  </div>
                  <ul className="rounded-lg bg-card py-1">
                    {sorted.filter((p) => p.date.startsWith(month)).map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => setOpen(p.id)} className="flex min-h-18 w-full items-center gap-3 rounded-lg py-2 pr-3 pl-4 text-left hover:bg-accent">
                          <span aria-hidden className="flex shrink-0">{p.items.filter((i) => i.bought).slice(0, 2).map((i, n) => <Tile key={n} name={i.name} category={i.category} className={n ? "-ml-6 rounded-full ring-3 ring-card" : "rounded-full"} />)}</span>
                          <span className="min-w-0 flex-1">
                            <strong className="block leading-snug break-words">{name(p)}</strong>
                            <span className="text-[0.9375rem] text-muted-foreground">{t("row", { date: format.dateTime(asDate(p.date), { weekday: "short", day: "numeric", month: "numeric" }), count: p.items.filter((i) => i.bought).length })}{p.items.some((i) => !i.bought) && <>, {t("leftCount", { count: p.items.filter((i) => !i.bought).length })}</>}</span>
                          </span>
                          {p.total !== null && <span className="shrink-0 font-semibold tabular-nums">{money(p.total)}</span>}
                          <ChevronRight className="size-5.5 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}
      <section className="grid justify-items-start gap-2 rounded-xl bg-card p-5">
        <CheckRow checked={!reminder.off} note={t("reminderNote")} onChange={(e) => restock.turn(e.target.checked)}>{t("reminder")}</CheckRow>
        {purchases.length > 0 && (
          <>
            <p className="max-w-prose text-muted-foreground">{t(account ? "whereAccount" : "whereGuest")}</p>
            {asking ? (
              <div className="flex flex-wrap gap-2">
                <Button autoFocus variant="outline" className="border-destructive text-destructive hover:text-destructive" onClick={() => { setAsking(false); void purchaseLog.clearAll(); }}>{t("clearSure")}</Button>
                <Button variant="ghost" onClick={() => setAsking(false)}>{t("keep")}</Button>
              </div>
            ) : <Button variant="ghost" className="-ml-3 text-destructive hover:text-destructive" onClick={() => setAsking(true)}>{t("clear")}</Button>}
          </>
        )}
      </section>
      {shown && <PurchaseDialog key={shown.id} purchase={shown} title={name(shown)} onClose={() => setOpen(null)} />}
    </div>
  );
}
