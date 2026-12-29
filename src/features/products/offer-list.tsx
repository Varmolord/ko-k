"use client";

import { Check, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useMoney } from "@/components/use-money";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import type { FeedOffer } from "@/lib/product-feed";
import { ProductPhoto } from "./product-photo";
import { isFood, offerCheckable, useCheck } from "./use-check";

/** Nabídky z partnerských feedů. Partnerský odkaz a čas načtení ceny jsou vždy vidět. */
export function OfferList({ offers, onAdd }: { offers: FeedOffer[]; onAdd?: (name: string) => void }) {
  const t = useTranslations();
  const format = useFormatter();
  const money = useMoney();
  const check = useCheck();
  const { data: { items } } = useUserData();
  const safe = offers.filter((o) => { const c = check(offerCheckable(`${o.name} ${o.brand ?? ""}`)); return !c.banned.length && !c.never; });
  if (!safe.length) return null;
  return (
    <ul className="divide-y">
      {safe.map((o) => {
        const label = o.name.slice(0, 80);
        const onList = items.some((i) => !i.done && i.name === label);
        return (
          <li key={`${o.shop} ${o.id}`} className="grid grid-cols-[4rem_1fr] items-start gap-x-4 gap-y-2 py-3">
            <ProductPhoto src={o.images[0]} name={o.name} className="size-16" />
            <div className="min-w-0">
              <p className="font-semibold break-words">{o.name}</p>
              <p><strong>{o.price === null ? t("common.priceUnknown") : money(o.price)}</strong>, {o.shop}</p>
              <p className="text-sm text-muted-foreground">{t("product.offers.loaded", { time: format.dateTime(new Date(o.loadedAt), { dateStyle: "short", timeStyle: "short" }) })}</p>
              {isFood(o.name) && <p className="font-semibold text-destructive">{t("rec.unverified")}</p>}
            </div>
            <div className="col-span-full flex flex-wrap items-center gap-x-4 gap-y-1 sm:col-span-1 sm:col-start-2">
              {onAdd && (
                <Button size="sm" variant="outline" disabled={onList} aria-label={t("shop.real.add", { name: o.name })} onClick={() => onAdd(label)}>
                  {onList ? <Check aria-hidden /> : <Plus aria-hidden />}{t(onList ? "rec.added" : "rec.add")}
                </Button>
              )}
              <a href={o.url} target="_blank" rel="noreferrer nofollow sponsored" className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
                {t("product.offers.open")}<span className="sr-only">: {o.name}</span>
              </a>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
