"use client";

import { ScanBarcode, Tag } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useDiscountText } from "@/components/discount-value";
import { useUserData } from "@/components/user-data";
import { couponStatus } from "@/lib/coupons";
import { Tile } from "@/components/art";
import { cn } from "@/lib/utils";
import { dealsByStore, dealsForItems, type WalletCoupon } from "@/lib/deals";

const MAX = 5;

/** Připomene u seznamu karty a platné slevy podle obchodů. Každé jen se zapnutým souhlasem v profilu. */
export function StoreDeals() {
  const t = useTranslations("list");
  const format = useFormatter();
  const discountText = useDiscountText();
  const { wallet, today, data: { items, profile } } = useUserData();
  const open = items.filter((i) => !i.done);
  const allowed = wallet.filter((i) => (i.kind === "card" ? profile.loyaltyCards : profile.dealAlerts));
  const groups = dealsByStore(allowed, open.flatMap((i) => i.store ?? []), today)
    // Sleva na jednu kategorii má smysl, jen když z ní na seznamu něco je.
    .map((g) => ({ ...g, coupons: g.coupons.filter((c) => !c.category || open.some((i) => i.category === c.category)) }))
    .filter((g) => g.cards.length + g.coupons.length > 0);
  if (open.length === 0 || groups.length === 0) return null;
  const link = "inline-flex min-h-11 max-w-full items-center gap-2 font-semibold underline underline-offset-4 outline-deal-foreground!";
  return (
    <section className="rounded-lg bg-deal px-5 py-4 text-deal-foreground">
      <h2>{t("deals")}</h2>
      <ul>
        {groups.slice(0, MAX).map((g) => (
          <li key={g.store} className="flex flex-wrap items-center gap-x-5">
            <span className="min-w-0 text-lg font-semibold">{g.store}</span>
            {g.cards.map((c) => <Link key={c.id} href={`/penezenka?karta=${c.id}`} className={link}><ScanBarcode className="size-5" aria-hidden />{t("showCard")}<span className="sr-only">: {g.store}</span></Link>)}
            {g.coupons.length > 0 && (
              <Link href="/penezenka?cast=slevy" className={link}><Tag className="size-5 shrink-0" aria-hidden /><span className="min-w-0">{t("deal", { discount: format.list(g.coupons.slice(0, 3).map((c) => discountText(c.discount))) })}</span></Link>
            )}
          </li>
        ))}
      </ul>
      {groups.length > MAX && <Link href="/penezenka" className={link}>{t("openWallet")}</Link>}
    </section>
  );
}

/** Slevy, které se hodí k něčemu na seznamu. */
export function ListDeals() {
  const t = useTranslations("home");
  const discountText = useDiscountText();
  const { wallet, today, data: { items, profile } } = useUserData();
  const deals = profile.dealAlerts ? dealsForItems(items, wallet, today) : [];
  if (deals.length === 0) return null;
  return (
    <section className="grid gap-2.5">
      <h2>{t("deals")}</h2>
      <ul className="grid grid-cols-2 gap-3">
        {deals.slice(0, 4).map(({ coupon, item }) => (
          <li key={coupon.id}>
            <Link href="/penezenka?cast=slevy" className="flex h-full min-h-25 flex-col justify-between gap-1 rounded-lg bg-deal p-3.5 lg:max-xl:p-3 text-deal-foreground outline-deal-foreground!">
              <strong className={cn("font-display leading-none font-extrabold break-words", coupon.discount.type === "other" ? "text-xl" : "text-2xl")}>{discountText(coupon.discount)}</strong>
              <span className="flex items-end justify-between gap-1.5">
                <span className="min-w-0 text-[0.9375rem] leading-tight font-semibold break-words lg:max-xl:text-sm">{coupon.store}<span className="sr-only">: {item.name}</span></span>
                <Tile name={item.name} category={item.category} className="-mt-1 size-10 bg-card/60" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Slevy, kterým končí platnost do 3 dnů. */
export function ExpiringDeals() {
  const t = useTranslations("home");
  const format = useFormatter();
  const discountText = useDiscountText();
  const { wallet, today, data: { profile, items } } = useUserData();
  const shown = dealsForItems(items, wallet, today).slice(0, 4).map((d) => d.coupon.id);
  const soon = wallet.filter((i): i is WalletCoupon => i.kind === "coupon" && couponStatus(i, today) === "expiring" && !shown.includes(i.id));
  if (!profile.dealAlerts || soon.length === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-4 rounded-lg bg-deal px-5 py-2 text-deal-foreground">
      <span className="min-w-0"><strong>{t("expiring")}</strong> {format.list(soon.slice(0, 3).map((c) => `${c.store} ${discountText(c.discount)}`))}</span>
      <Link href="/penezenka?cast=slevy" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 outline-deal-foreground!">{t("openDeals")}</Link>
    </p>
  );
}
