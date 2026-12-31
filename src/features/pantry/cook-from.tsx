"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Plate } from "@/components/art";
import { useUserData } from "@/components/user-data";
import { useRecipes } from "@/features/recipes/use-recipes";
import { plateArt } from "@/lib/art";
import { cookable, type PantryItem } from "@/lib/pantry";
import { buildShopping, recipeIds, recipeLines } from "@/lib/recipes";
import { normalizeText } from "@/lib/text";

const SHOWN = 4;

/** Co jde uvařit z toho, co je doma: vlastní recepty i vestavěná jídla. Bez AI. */
export function CookFrom({ items }: { items: PantryItem[] }) {
  const t = useTranslations("pantry");
  const names = useTranslations("dishes");
  const format = useFormatter();
  const { today, data: { profile, health } } = useUserData();
  const recipes = useRecipes();
  const disliked = new Set(profile.dislikes.map((d) => normalizeText(d.label)));
  const dishes = [
    ...recipes.map((r) => ({ key: r.id, name: r.name, raw: r.raw, href: `/recepty#${r.id}` })),
    ...recipeIds.map((id) => ({ key: id as string, name: names(id), raw: recipeLines(id), href: `/nakoupit?jidlo=${id}` })),
  ].filter((d) => !disliked.has(normalizeText(d.name)) && buildShopping(d.raw, 1, profile, health).every((l) => !l.disliked && l.allergens.length + l.diets.length === 0));
  const found = cookable(dishes, items, today).slice(0, SHOWN);
  if (!found.length) return null;
  return (
    <section className="grid gap-3">
      <h2>{t("cook.title")}</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {found.map(({ dish, have, total, rescues }) => (
          <li key={dish.key}>
            <Link href={dish.href} className="flex h-full items-center gap-4 rounded-lg bg-card p-3 hover:bg-accent">
              <Plate art={plateArt(dish.name, dish.raw)} className="size-18" />
              <span className="min-w-0 leading-snug">
                <strong className="block break-words">{dish.name}</strong>
                <span className="block text-muted-foreground">{t("cook.have", { have, total })}</span>
                {rescues.length > 0 && <span className="block font-semibold text-primary">{t("cook.rescues", { list: format.list(rescues.slice(0, 2).map((r) => r.name.split(",")[0]!)) })}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">{t("cook.note")}</p>
    </section>
  );
}
