"use client";

import { ScanBarcode, Tag } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useDiscountText } from "@/components/discount-value";
import { useUserData } from "@/components/user-data";
import { couponStatus } from "@/lib/coupons";
import { dealsByStore, type WalletCoupon } from "@/lib/deals";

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
  const link = "inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4 outline-paper-ink!";
  return (
    <section className="rounded-sm bg-paper-sale px-4 py-3 text-paper-ink">
      <h2 className="text-2xl">{t("deals")}</h2>
      <ul>
        {groups.slice(0, MAX).map((g) => (
          <li key={g.store} className="flex flex-wrap items-center gap-x-5">
            <span className="text-lg font-semibold">{g.store}</span>
            {g.cards.map((c) => <Link key={c.id} href={`/penezenka?karta=${c.id}`} className={link}><ScanBarcode className="size-5" aria-hidden />{t("showCard")}<span className="sr-only">: {g.store}</span></Link>)}
            {g.coupons.length > 0 && (
              <Link href="/penezenka?cast=slevy" className={link}><Tag className="size-5" aria-hidden />{t("deal", { discount: format.list(g.coupons.slice(0, 3).map((c) => discountText(c.discount))) })}</Link>
            )}
          </li>
        ))}
      </ul>
      {groups.length > MAX && <Link href="/penezenka" className={link}>{t("openWallet")}</Link>}
    </section>
  );
}

/** Slevy, kterým končí platnost do 3 dnů. */
export function ExpiringDeals() {
  const t = useTranslations("home");
  const format = useFormatter();
  const discountText = useDiscountText();
  const { wallet, today, data: { profile } } = useUserData();
  const soon = wallet.filter((i): i is WalletCoupon => i.kind === "coupon" && couponStatus(i, today) === "expiring");
  if (!profile.dealAlerts || soon.length === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-4 rounded-sm bg-paper-sale px-4 py-2 text-lg text-paper-ink">
      <span><strong>{t("expiring")}</strong> {format.list(soon.slice(0, 3).map((c) => `${c.store} ${discountText(c.discount)}`))}</span>
      <Link href="/penezenka?cast=slevy" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 outline-paper-ink!">{t("openDeals")}</Link>
    </p>
  );
}
