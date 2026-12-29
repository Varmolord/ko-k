"use client";

import { BookOpen, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRecipes } from "./use-recipes";

export function MyRecipesLink() {
  const t = useTranslations("recipes");
  const count = useRecipes().length;
  return (
    <Link href="/recepty" className="flex min-h-16 max-w-2xl items-center gap-4 rounded-lg bg-card px-4 py-2.5 hover:bg-accent">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-secondary text-primary"><BookOpen className="size-6" aria-hidden /></span>
      <span className="min-w-0 flex-1"><strong className="block">{t("title")}</strong><span className="text-[0.9375rem] text-muted-foreground">{count ? t("count", { count }) : t("linkHint")}</span></span>
      <ChevronRight className="size-5.5 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />
    </Link>
  );
}
