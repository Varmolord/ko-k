"use client";

import { BookmarkCheck, BookmarkPlus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Plan } from "@/features/shopping/shopping-plan";
import { newId } from "@/lib/item-actions";
import { MAX_LINES, MAX_RECIPES, recipeBook } from "@/lib/recipe-book";
import { useRecipes } from "./use-recipes";

/** Uloží právě zobrazené jídlo do receptů na jedno ťuknutí. */
export function SaveRecipe({ plan, name }: { plan: Plan; name: string }) {
  const t = useTranslations("recipes");
  const recipes = useRecipes();
  const [saved, setSaved] = useState<string | null>(null);
  // Stejný odkaz podruhé neukládáme, jen ho otevřeme.
  const id = saved ?? (plan.recipe ? recipes.find((r) => r.url === plan.recipe!.url)?.id : undefined);
  if (id) return <Button asChild variant="outline" className="h-13"><Link href={`/recepty#${id}`}><BookmarkCheck aria-hidden />{t("openSaved")}</Link></Button>;
  if (recipes.length >= MAX_RECIPES) return <p className="self-center">{t("full")}</p>;
  const save = () => {
    const next = newId();
    void recipeBook.save({
      id: next, name: name.slice(0, 60), raw: plan.raw.slice(0, MAX_LINES), scale: plan.scale === "batches" ? "batches" : "persons",
      servings: plan.recipe?.servings ?? null, url: plan.recipe?.url ?? null, note: plan.steps ?? null, ai: plan.ai ?? null, foreign: plan.recipe?.foreign ?? false, savedAt: new Date().toISOString(),
    });
    setSaved(next);
  };
  return <Button variant="outline" className="h-13" onClick={save}><BookmarkPlus aria-hidden />{t("save")}</Button>;
}
