"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Package } from "@/components/shelf/package";
import { Button } from "@/components/ui/button";
import { ExpiringDeals } from "@/components/store-deals";
import { useUserData } from "@/components/user-data";
import type { FoodIdea } from "@/lib/schemas";

const link = "inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4";

const shopping: FoodIdea["pack"][] = [
  { shape: "carton", color: "#3b7fb5", accent: "#eaf5ff" },
  { shape: "jar", color: "#c5301f", accent: "#fff4e4" },
  { shape: "bottle", color: "#e8b02c", accent: "#fffbe6" },
  { shape: "bag", color: "#4d8a3f", accent: "#efffe6" },
];
const comparing: FoodIdea["pack"][] = [
  { shape: "tub", color: "#5a4fa3", accent: "#e9e4ff" },
  { shape: "tub", color: "#d9661f", accent: "#ffe9c7" },
];

/** Jedna otázka, dvě odpovědi. Kdo ještě nic nenastavil, vidí nejdřív jen nastavení. */
export function HomeView() {
  const t = useTranslations("home");
  const { ready, data: { profile, items } } = useUserData();
  if (!ready) return <h1>{t("title")}</h1>;
  const left = items.filter((i) => !i.done).length;

  if (!profile.onboardedAt) {
    return (
      <div className="grid gap-10">
        <section className="grid justify-items-start gap-6">
          <h1 className="max-w-3xl">{t("startTitle")}</h1>
          <p className="max-w-prose text-xl">{t("startText")}</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button asChild className="h-14 px-7 text-xl"><Link href="/pruvodce">{t("startButton")}</Link></Button>
            <Link href="/nakoupit" className={link}>{t("startSkip")}</Link>
          </div>
        </section>
        <ol className="grid gap-x-8 gap-y-5 sm:grid-cols-3">
          {([1, 2, 3] as const).map((n) => (
            <li key={n} className="flex gap-4 border-t-4 border-rail pt-4">
              <span aria-hidden className="font-label text-5xl leading-none font-extrabold text-primary">{n}</span>
              <span><strong className="block text-lg">{t(`step${n}.title`)}</strong>{t(`step${n}.text`)}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <div className="grid gap-8">
      <h1>{profile.nickname ? t("titleName", { name: profile.nickname }) : t("title")}</h1>
      <ExpiringDeals />
      <div className="grid gap-5 md:grid-cols-2">
        <Tile href="/nakoupit" title={t("shop.title")} text={t("shop.text")} packs={shopping} />
        <Tile href="/porovnavac" title={t("compare.title")} text={t("compare.text")} packs={comparing} />
      </div>
      <p className="flex flex-wrap items-center gap-x-4 text-lg">
        {items.length === 0 ? t("listEmpty") : left ? t("listLeft", { count: left }) : t("listDone")}
        {items.length > 0 && <Link href="/seznam" className={link}>{t("openList")}</Link>}
      </p>
      {/* V nainstalované aplikaci odkaz nemá smysl, schová ho CSS. */}
      <p className="standalone:hidden"><Link href="/instalace" className={link}>{t("install")}</Link></p>
    </div>
  );
}

function Tile({ href, title, text, packs }: { href: string; title: string; text: string; packs: FoodIdea["pack"][] }): ReactNode {
  return (
    <Link href={href} className="group grid overflow-hidden rounded-lg border-2 border-input bg-card hover:border-primary">
      <span aria-hidden className="flex items-end justify-center gap-4 px-4 pt-6">
        {packs.map((pack, i) => <Package key={i} pack={pack} className="h-24 w-auto sm:h-32" />)}
      </span>
      <span aria-hidden className="h-3 bg-rail" />
      <span className="grid gap-1.5 p-5">
        <span className="font-label text-5xl leading-none font-extrabold text-primary group-hover:underline">{title}</span>
        <span className="text-lg">{text}</span>
      </span>
    </Link>
  );
}
