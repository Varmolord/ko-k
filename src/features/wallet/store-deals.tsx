"use client";

import { Camera, ExternalLink, Search } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import type { PublicCoupons } from "@/lib/coupon-providers";
import type { WalletCard } from "@/lib/deals";
import { dealSearch, eshopCoupons, flyersFor, lidlCoupons } from "@/lib/flyers";
import { FindCoupons } from "./find-coupons";

const SHOWN = 12;

/** Skutečné slevy tam, kde je obchody zveřejňují. Nic z nich nepřebíráme, jen na ně vedeme. */
export function StoreDeals({ data }: { data: PublicCoupons }) {
  const t = useTranslations("wallet.deals");
  const { data: { items }, wallet } = useUserData();
  const [query, setQuery] = useState("");
  const left = items.filter((i, n) => !i.done && items.findIndex((x) => x.name === i.name) === n).slice(0, SHOWN);
  const cards = wallet.filter((i): i is WalletCard => i.kind === "card");
  const search = () => window.open(dealSearch(query), "_blank", "noopener,noreferrer");

  return (
    <div className="grid gap-10">
      <section className="grid gap-4">
        <h2>{t("now")}</h2>
        <p className="max-w-prose text-muted-foreground">{t("nowHint")}</p>
        <form className="flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); if (query.trim()) search(); }}>
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} aria-label={t("label")} placeholder={t("placeholder")} className="h-13" />
          <Button type="submit" className="h-13 shrink-0 font-bold" disabled={!query.trim()}><Search aria-hidden />{t("go")}</Button>
        </form>
        {left.length > 0 && (
          <div className="grid gap-2">
            <h3 className="font-semibold">{t("fromList")}</h3>
            <ul className="flex flex-wrap gap-2">
              {left.map((i) => (
                <li key={i.id} className="max-w-full">
                  <Away href={dealSearch(i.name)} className="flex min-h-12 items-center gap-2 rounded-full bg-card py-1 pr-4 pl-1.5 font-semibold hover:bg-accent">
                    <Tile name={i.name} category={i.category} className="size-9 rounded-full" />
                    <span className="min-w-0 truncate">{i.name}</span>
                  </Away>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="grid gap-4">
        <h2>{t("flyers")}</h2>
        <p className="max-w-prose text-muted-foreground">{t("flyersHint")}</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {flyersFor(cards).map((f) => (
            <li key={f.store}><Row href={f.url} title={f.store} hint={t("flyer")} /></li>
          ))}
        </ul>
      </section>

      <section className="grid gap-4">
        <h2>{t("coupons")}</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          <li><Row href={lidlCoupons} title={t("lidl")} hint={t("lidlHint")} /></li>
          <li><Row href={eshopCoupons} title={t("eshops")} hint={t("eshopsHint")} /></li>
        </ul>
        {(data.coupons.length > 0 || data.failed) && <FindCoupons data={data} />}
      </section>

      <section className="flex max-w-2xl flex-wrap items-center gap-4 rounded-lg bg-secondary p-5">
        <div className="min-w-56 flex-1">
          <h2 className="text-lg">{t("saveTitle")}</h2>
          <p>{t("saveHint")}</p>
        </div>
        <Button asChild><Link href="/penezenka?cast=slevy"><Camera aria-hidden />{t("save")}</Link></Button>
      </section>
    </div>
  );
}

function Away({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  const t = useTranslations("wallet.deals");
  return <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}<span className="sr-only">, {t("newTab")}</span></a>;
}

function Row({ href, title, hint }: { href: string; title: string; hint: string }) {
  return (
    <Away href={href} className="flex h-full min-h-18 items-center gap-3 rounded-lg bg-card px-4 py-3 hover:bg-accent">
      <span className="min-w-0 flex-1 leading-snug"><strong className="block break-words">{title}</strong><span className="text-[0.9375rem] text-muted-foreground">{hint}</span></span>
      <ExternalLink className="size-5 shrink-0 text-primary" aria-hidden />
    </Away>
  );
}
