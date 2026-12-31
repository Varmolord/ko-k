"use client";

import { ChevronRight, Refrigerator } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Plate } from "@/components/art";
import { useUserData } from "@/components/user-data";
import { plateArt } from "@/lib/art";
import { atHome, freshness } from "@/lib/pantry";
import { useCookable } from "./cook-from";
import { usePantry, usePantryFormat } from "./use-pantry";

/** Na úvodu: co spotřebovat nejdřív, nebo pozvánka, dokud je spíž prázdná. */
export function PantryCard() {
  const t = useTranslations("pantry.card");
  const format = useFormatter();
  const { today } = useUserData();
  const items = usePantry();
  const show = usePantryFormat();
  const first = useCookable(items)[0];
  const urgent = items.filter((i) => ["past", "soon"].includes(freshness(i, today)));
  if (first?.rescues.length) {
    return (
      <Link href={first.dish.href} className="flex items-center gap-4 rounded-lg bg-card p-4 hover:bg-accent">
        <Plate art={plateArt(first.dish.name, first.dish.raw)} className="size-16" />
        <span className="min-w-0 flex-1">
          <strong className="block break-words">{t("cook", { dish: first.dish.name })}</strong>
          <span className="break-words text-muted-foreground">{t("cookWhy", { list: format.list(first.rescues.slice(0, 3).map((r) => `${r.name.split(",")[0]} (${show.deadline(r, today)})`)) })}</span>
        </span>
        <ChevronRight className="size-6 shrink-0 text-primary" aria-hidden />
      </Link>
    );
  }
  return (
    <Link href="/spiz" className="flex items-center gap-4 rounded-lg bg-card p-4 hover:bg-accent">
      <Refrigerator className="size-7 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1">
        <strong className="block">{urgent.length ? t("urgent", { count: urgent.length }) : t(items.length ? "title" : "empty")}</strong>
        <span className="break-words text-muted-foreground">{urgent.length ? format.list([...urgent.slice(0, 3).map((i) => i.name), ...(urgent.length > 3 ? [t("more", { count: urgent.length - 3 })] : [])]) : items.length ? t("count", { count: items.length }) : t("emptyHint")}</span>
      </span>
      <ChevronRight className="size-6 shrink-0 text-primary" aria-hidden />
    </Link>
  );
}

/** Nad seznamem: co z něj už je doma. Nic neškrtá, rozhodne člověk. */
export function HaveAtHome() {
  const t = useTranslations("pantry");
  const show = usePantryFormat();
  const format = useFormatter();
  const { today, data: { items } } = useUserData();
  const pantry = usePantry();
  const have = [...new Set(items.filter((i) => !i.done).flatMap((i) => atHome({ ingredient: null, name: i.name }, pantry, today).filter((f) => f.sure).map((f) => f.item)))];
  if (!have.length) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-4 rounded-lg bg-secondary px-5 py-2">
      <span className="min-w-0 break-words"><strong>{t("haveAtHome")}</strong> {format.list(have.slice(0, 6).map((i) => (i.amount === null ? i.name : `${i.name} (${show.amount(i.amount, i.unit)})`)))}</span>
      <Link href="/spiz" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("openPantry")}</Link>
    </p>
  );
}
