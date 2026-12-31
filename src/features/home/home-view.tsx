"use client";

import { ChevronRight, ScanBarcode, Sparkles, Store } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Plate, Tile } from "@/components/art";
import { Logo, ProfileLink } from "@/components/layout/app-shell";
import { ExpiringDeals, ListDeals } from "@/components/store-deals";
import { Button } from "@/components/ui/button";
import { usePurchases } from "@/components/use-prices";
import { useUserData } from "@/components/user-data";
import type { ArtName } from "@/lib/art";
import { PantryCard } from "@/features/pantry/pantry-card";
import { ProductShelf } from "@/features/products/product-shelf";
import { purchaseHistory } from "@/lib/purchase-history";
import { RestockDialog } from "./restock-dialog";
import { Invites, JoinedLists } from "@/components/invites";
import { useMemberships } from "@/components/use-memberships";
import { Shortcuts } from "./shortcuts";

const link = "inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4";

/** Úvod je nákupní seznam. Kdo je tu poprvé, vidí, co aplikace umí a kde začít. */
export function HomeView() {
  const t = useTranslations("home");
  const { ready, account, accountsEnabled, lists, data: { profile } } = useUserData();
  const purchases = usePurchases();
  const { joined } = useMemberships();
  const history = useSyncExternalStore(purchaseHistory.subscribe, purchaseHistory.get, purchaseHistory.getServer);
  if (!ready) return <h1 className="sr-only">{t("list")}</h1>;
  if (!profile.onboardedAt && lists.items.length + lists.others.length + purchases.length + history.length + joined.length === 0) return <Start signIn={accountsEnabled && !account} />;

  return (
    <div className="grid gap-6">
      <Invites />
      {/* Nadpisy vedle sebe, pod nimi oba sloupce začínají i končí ve stejné výšce. */}
      <div className="grid gap-6 lg:grid-cols-2 lg:gap-x-8">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex min-h-11 items-center justify-between gap-4">
            <h1 className="min-w-0 break-words lg:truncate lg:text-[1.375rem] lg:leading-normal lg:font-bold">{lists.active?.name ?? t("list")}</h1>
            <ProfileLink />
          </div>
          <div className="flex flex-1 flex-col gap-2.5">
            <ListHero />
            <Link href="/pridat" className="flex h-14 shrink-0 items-center justify-between rounded-full bg-card pr-1.5 pl-5 text-muted-foreground hover:bg-accent">
              {t("add")}
              <span className="grid size-11 place-items-center rounded-full bg-secondary text-primary"><ScanBarcode className="size-6" aria-hidden /></span>
            </Link>
          </div>
        </div>
        <Shortcuts />
      </div>
      <div className="grid gap-6 empty:hidden lg:grid-cols-2 lg:items-start lg:gap-x-8 lg:*:only:col-span-2">
        <JoinedLists />
        <PantryCard />
        <ListDeals />
        <ExpiringDeals />
        {(!profile.onboardedAt || !profile.goals.length) && (
          <Link href={profile.onboardedAt ? "/pruvodce?sekce=goals" : "/pruvodce"} className="flex items-center gap-4 rounded-lg bg-card p-4 hover:bg-accent">
            <Sparkles className="size-7 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1"><strong className="block">{t("goal")}</strong><span className="text-muted-foreground">{t("goalHint")}</span></span>
            <ChevronRight className="size-6 shrink-0 text-primary" aria-hidden />
          </Link>
        )}
      </div>
      <ProductShelf />
      {/* V nainstalované aplikaci odkaz nemá smysl, schová ho CSS. */}
      <p className="standalone:hidden"><Link href="/instalace" className={link}>{t("install")}</Link></p>
      <RestockDialog />
    </div>
  );
}

function ListHero() {
  const t = useTranslations("home");
  const { data: { items } } = useUserData();
  const open = items.filter((i) => !i.done);
  const SHOWN = 3;
  return (
    <section className="@container relative flex-1 overflow-hidden rounded-xl bg-hero p-5.5 text-hero-foreground">
      <Plate art="kosik" className="absolute -top-3 -right-12 size-36 @sm:size-44" />
      <div className="relative grid h-full content-between justify-items-start gap-4">
        <div className="max-w-[60%]">
          <p className="font-display text-4xl leading-none @max-[20rem]:text-3xl font-extrabold tracking-tight">
            {open.length ? t("left", { count: open.length }) : t(items.length ? "allDone" : "nothing")}
          </p>
        </div>
        {open.length > 0 && (
          <p aria-hidden className="flex items-center">
            {open.slice(0, SHOWN).map((i, n) => <Tile key={i.id} name={i.name} category={i.category} className={n ? "-ml-2.5 rounded-full ring-3 ring-hero" : "rounded-full ring-3 ring-hero"} />)}
            {open.length > SHOWN && (
              <>
                <span className="ml-3 font-medium text-hero-soft @max-[21rem]:hidden">{t("more", { count: open.length - SHOWN })}</span>
                <span className="-ml-2.5 grid h-12 min-w-12 place-items-center rounded-full bg-hero-track px-2 font-semibold ring-3 ring-hero @min-[21rem]:hidden">+{open.length - SHOWN}</span>
              </>
            )}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {open.length ? (
            <>
              <Button asChild variant="action" className="h-13 text-lg font-bold"><Link href="/seznam?nakup=1"><Store aria-hidden />{t("go")}</Link></Button>
              <Link href="/seznam" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 outline-hero-foreground!">{t("openList")}</Link>
            </>
          ) : (
            <Button asChild variant="action" className="h-13 text-lg font-bold"><Link href="/pridat">{t("fill")}</Link></Button>
          )}
        </div>
      </div>
    </section>
  );
}

const steps = [["seznam", "papir"], ["karty", "kosik"], ["porovnat", "sluchatka"]] as const satisfies readonly (readonly [string, ArtName])[];

function Start({ signIn }: { signIn: boolean }) {
  const t = useTranslations("home.start");
  return (
    <div className="grid gap-8">
      <Invites />
      <div className="flex items-center justify-between gap-4 lg:hidden"><Logo /><ProfileLink /></div>
      <section className="relative overflow-hidden rounded-xl bg-hero p-6 text-hero-foreground sm:p-10">
        <Plate art="kosik" className="absolute -right-14 -bottom-10 size-52 sm:-right-6 sm:size-72" />
        <div className="relative grid justify-items-start gap-4 pb-28 sm:max-w-[60%] sm:pb-0">
          <h1>{t("title")}</h1>
          <p className="text-lg text-hero-soft">{t("text")}</p>
          <Button asChild variant="action" className="h-14 px-7 text-lg font-bold"><Link href="/pridat">{t("button")}</Link></Button>
        </div>
      </section>
      <ul className="grid gap-3 sm:grid-cols-3">
        {steps.map(([key, art]) => (
          <li key={key} className="flex items-center gap-4 rounded-lg bg-card p-4 sm:flex-col sm:items-start">
            <Plate art={art} className="size-16" />
            <span><strong className="block text-lg">{t(`${key}.title`)}</strong><span className="text-muted-foreground">{t(`${key}.text`)}</span></span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-x-6 gap-y-1">
        <Link href="/pruvodce" className={link}>{t("tastes")}</Link>
        {signIn && <Link href="/ucet/prihlaseni" className={link}>{t("signIn")}</Link>}
        <Link href="/instalace" className={`${link} standalone:hidden`}>{t("install")}</Link>
      </div>
      <ProductShelf />
    </div>
  );
}
