"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { CravingPicker } from "@/components/craving-picker";
import { useDiscountText } from "@/components/discount-value";
import { useSampleState } from "@/components/sample-state";
import { Shelf } from "@/components/shelf/shelf";
import { useUserData } from "@/components/user-data";
import { sampleProducts } from "@/data/samples";
import { couponStatus } from "@/lib/coupons";
import { recommend } from "@/lib/matching";

const link = "font-semibold text-primary underline underline-offset-4";

export function HomeView() {
  const t = useTranslations();
  const format = useFormatter();
  const discountText = useDiscountText();
  const { coupons, today } = useSampleState();
  const { ready, data: { profile, health, items } } = useUserData();

  const picks = recommend(sampleProducts, profile, health, null).items.slice(0, 5).map((r) => r.product);
  const left = items.filter((i) => !i.done);
  const expiring = coupons.filter((c) => couponStatus(c, today) === "expiring");

  return (
    <div className="grid gap-12 lg:gap-16">
      <section className="grid gap-6">
        <h1>{t("home.title")}</h1>
        <CravingPicker />
        {ready && !profile.onboardedAt && (
          <p className="max-w-prose">
            {t("home.guide")} <Link href="/pruvodce" className={link}>{t("home.guideLink")}</Link>
          </p>
        )}
      </section>

      <section className="grid min-w-0 gap-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2>{t("home.shelf")}</h2>
          <Link href="/doporuceni" className={link}>{t("home.shelfLink")}</Link>
        </div>
        {/* Dokud nejsou načtené alergie, regál nic nenabízí. */}
        <Shelf products={ready ? picks : []} label={t("home.shelf")} />
      </section>

      <div className="grid gap-12 md:grid-cols-2 md:gap-10">
        <section className="grid content-start gap-4">
          <h2>{left.length ? t("home.listLeft", { count: left.length }) : t(items.length ? "home.listDone" : "home.listEmpty")}</h2>
          {left.length > 0 && (
            <ul className="divide-y border-y">
              {left.slice(0, 4).map((i) => (
                <li key={i.id} className="flex justify-between gap-4 py-2.5">
                  <span className="min-w-0 break-words">{i.name}</span>
                  <span className="shrink-0 text-muted-foreground">{t("list.quantity", { count: i.quantity })}</span>
                </li>
              ))}
            </ul>
          )}
          <p><Link href="/seznam" className={link}>{t("home.openList")}</Link></p>
        </section>

        <section className="grid content-start gap-4">
          <h2>{t("home.expiring")}</h2>
          {expiring.length === 0 && <p className="text-muted-foreground">{t("home.noExpiring")}</p>}
          {expiring.map((c) => (
            <div key={c.id} className="flex gap-4 border-y py-3">
              <p className="font-label self-start rounded-sm bg-paper-sale px-2.5 pt-1.5 pb-1 text-4xl leading-none font-extrabold text-paper-ink">
                {discountText(c.discount)}
              </p>
              <div>
                <p className="font-semibold">{t(`samples.stores.${c.store}`)}</p>
                <p>{t(`samples.coupons.${c.id}`)}</p>
                {c.validUntil && (
                  <p className="text-muted-foreground">
                    {t("wallet.valid")} {format.dateTime(new Date(`${c.validUntil}T12:00:00Z`), { day: "numeric", month: "long" })}
                  </p>
                )}
              </div>
            </div>
          ))}
          <p><Link href="/penezenka" className={link}>{t("home.openWallet")}</Link></p>
        </section>
      </div>
    </div>
  );
}
