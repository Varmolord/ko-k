"use client";

import { Ban, CookingPot, Minus, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Plate, Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { useFoodLabel } from "@/components/use-food-label";
import { useUserData } from "@/components/user-data";
import { plateArt } from "@/lib/art";
import { buildShopping, shoppingAmount, type RawLine, type ShoppingLine } from "@/lib/recipes";
import { categorySchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { usePantry, usePantryFormat } from "@/features/pantry/use-pantry";
import { notice } from "@/components/notice";
import { stockFor, takeFrom } from "@/lib/pantry";
import { pantryBook } from "@/lib/pantry-book";
import { SaveRecipe } from "@/features/recipes/save-recipe";

export type Plan = {
  name: string;
  raw: RawLine[];
  /** Co se násobí: lidé, celý recept bez počtu porcí, nebo nic (seznam a produkty z fotky). */
  scale: "persons" | "batches" | "none";
  /** Počet, se kterým přehled začne. */
  count: number;
  /** Kdo suroviny navrhl nebo přečetl, když to byla AI. */
  ai?: "dish" | "page" | "photo" | "text";
  products?: boolean;
  recipe?: { url: string; host: string; servings: number | null; foreign: boolean };
  /** Postup, který se s receptem uloží. */
  steps?: string;
  /** Už uložený recept, znovu ho uložit nejde. */
  saved?: boolean;
};

/** Společný přehled surovin pro jídlo, recept z webu i fotku. */
export function ShoppingPlan({ plan, onAgain, againLabel, children }: { plan: Plan; onAgain: () => void; againLabel?: string; /** Co patří k receptu pod suroviny. */ children?: ReactNode }) {
  const t = useTranslations();
  const format = useFormatter();
  const food = useFoodLabel();
  const { addDish, today, data: { profile, health } } = useUserData();
  const pantry = usePantry();
  const show = usePantryFormat();
  const [count, setCount] = useState(plan.count);
  /** Co uživatel sám přepnul. Jinak platí výchozí: vše kromě toho, co nemá rád nebo má doma. */
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [added]);

  const lines = buildShopping(plan.raw, plan.scale === "none" ? 1 : count, profile, health);
  const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const name = (l: ShoppingLine) => capital(l.ingredient ? food.ingredient(l.ingredient) : l.name);
  // U věcí vyfocených k nákupu zásoby neodečítáme, ty člověk chce koupit.
  const stock = new Map(plan.products ? [] : lines.map((l) => [l.key, stockFor(l, pantry, today)]));
  const home = (l: ShoppingLine) => stock.get(l.key) ?? null;
  const banned = (l: ShoppingLine) => l.allergens.length + l.diets.length > 0;
  const checked = (l: ShoppingLine) => !banned(l) && (changed[l.key] ?? (!l.disliked && home(l)?.missing !== 0));
  const chosen = lines.filter(checked);
  const sorted = categorySchema.options.flatMap((c) => lines.filter((l) => l.category === c));
  const title = capital(plan.name);

  const add = () => {
    // Bez množství jde na seznam jeden kus: koupit se má, kolik přesně, nevíme.
    addDish(title, chosen.map((l) => ({ name: name(l), category: l.category, amount: home(l)?.missing || l.need || 1, unit: l.need === null ? "pcs" : l.unit })));
    setAdded(chosen.length);
  };

  const usedHere = takeFrom(lines.filter((l) => !banned(l)), plan.products ? [] : pantry, today);
  const cooked = () => {
    const before = [...usedHere.save, ...usedHere.remove].map((i) => pantry.find((p) => p.id === i.id)!);
    void pantryBook.change(usedHere.save, usedHere.remove.map((i) => i.id));
    notice.show(t("pantry.cooked", { count: before.length }), { label: t("comfort.undo"), run: () => void pantryBook.change(before, []) });
  };

  const again = againLabel ?? t("recipe.again");
  if (added !== null) {
    return (
      <section className="grid justify-items-start gap-4">
        <h2 ref={heading} tabIndex={-1} className="outline-none">{t("shop.added", { count: added })}</h2>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href="/seznam">{t("shop.openList")}</Link></Button>
          {!plan.saved && plan.scale !== "none" && <SaveRecipe plan={plan} name={title} />}
          <Button variant="outline" onClick={onAgain}>{again}</Button>
        </div>
      </section>
    );
  }

  return (
    <section className="grid gap-5">
      <div className="grid gap-4">
        <div className="flex items-center gap-4">
          {plan.scale !== "none" && <Plate art={plateArt(plan.name, plan.raw)} className="size-20" />}
          <div className="min-w-0">
            <h2 ref={heading} tabIndex={-1} className="text-2xl break-words outline-none">{title}</h2>
            {plan.recipe && (
              <a href={plan.recipe.url} target="_blank" rel="noreferrer nofollow" className="inline-flex min-h-8 items-center break-all text-primary underline underline-offset-4">
                {t("recipe.source", { host: plan.recipe.host })}
              </a>
            )}
          </div>
        </div>
        {plan.ai && (
          <p className="flex max-w-prose items-start gap-3 rounded-md bg-secondary px-4 py-3 font-semibold">
            <Sparkles className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />{t(`recipe.ai.${plan.ai}`)}
          </p>
        )}
        {plan.recipe?.foreign && <p className="max-w-prose font-semibold text-destructive">{t("recipe.foreign")}</p>}
        {plan.scale !== "none" && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Stepper scale={plan.scale} value={count} onChange={setCount} />
            {plan.scale === "batches" && <p className="max-w-prose text-muted-foreground">{t("recipe.noServings")}</p>}
            {plan.recipe?.servings && <p className="text-muted-foreground">{t("recipe.servings", { count: plan.recipe.servings })}</p>}
          </div>
        )}
        <p className="max-w-prose">{t(plan.products ? "recipe.productsHint" : lines.some((l) => home(l)?.missing === 0) ? "pantry.planHint" : "shop.dish.resultHint")}</p>
      </div>
      <ul className="rounded-lg bg-card px-4 py-1 lg:columns-2 lg:gap-10">
        {sorted.map((l) => (
          <li key={l.key} className="break-inside-avoid">
            {banned(l) ? (
              <div className="flex items-start gap-3 py-3">
                <Ban className="size-6 shrink-0 text-destructive" aria-hidden />
                <div className="min-w-0">
                  <p className="text-lg break-words text-muted-foreground line-through">{name(l)}</p>
                  <p className="font-semibold text-destructive">
                    {t("shop.banned", { list: format.list([...l.allergens.map((a) => t(`allergens.${a}`)), ...l.diets.map((d) => t(`diets.${d}`))]) })}
                  </p>
                </div>
              </div>
            ) : (
              <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                <input
                  type="checkbox" checked={checked(l)} className="tick"
                  onChange={(e) => setChanged({ ...changed, [l.key]: e.target.checked })}
                />
                <Tile name={l.ingredient ? l.name : name(l)} category={l.category} className="size-11" />
                <span className="min-w-0 flex-1">
                  <span className={cn("font-semibold break-words", !checked(l) && "text-muted-foreground")}>{name(l)}</span>
                  {l.note && <span className="block text-muted-foreground">{t("recipe.note", { amount: l.note })}</span>}
                  {home(l) && <span className="block font-semibold text-positive">{t(home(l)!.sure ? "pantry.have" : "pantry.haveSimilar", { list: format.list(home(l)!.items.slice(0, 2).map((i) => (i.amount === null ? i.name : `${i.name} ${show.amount(i.amount, i.unit)}`))) })}</span>}
                  {l.disliked && <span className="block text-muted-foreground">{t("shop.disliked")}</span>}
                </span>
                {l.amount !== null && <span className="shrink-0 font-semibold tabular-nums text-muted-foreground">{t(`shop.unit.${l.unit}`, { amount: format.number(home(l)?.missing ? shoppingAmount(home(l)!.missing!, l.unit) : l.amount) })}</span>}
              </label>
            )}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">{t("shop.checkLabel")}</p>
      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] grid short:static bg-background py-3 sm:justify-items-start lg:bottom-0">
        {chosen.length === 0 && lines.every((l) => home(l)?.missing === 0)
          ? <p className="text-lg font-semibold">{t("pantry.allHome")}</p>
          : <Button className="h-13 text-lg" disabled={chosen.length === 0} onClick={add}>{t("shop.addCount", { count: chosen.length })}</Button>}
      </div>
      {plan.steps && (
        <section className="grid gap-2 rounded-lg bg-card p-5">
          <h3 className="text-lg">{t("pantry.steps")}</h3>
          <p className="max-w-prose break-words whitespace-pre-line">{plan.steps}</p>
        </section>
      )}
      {children}
      <div className="flex flex-wrap gap-3">
        {usedHere.save.length + usedHere.remove.length > 0 && <Button variant="outline" className="h-13" onClick={cooked}><CookingPot aria-hidden />{t("pantry.cookNow")}</Button>}
        {!plan.saved && plan.scale !== "none" && <SaveRecipe plan={plan} name={title} />}
        <Button variant="ghost" className="h-13" onClick={onAgain}>{again}</Button>
      </div>
    </section>
  );
}

function Stepper({ scale, value, onChange }: { scale: "persons" | "batches"; value: number; onChange: (value: number) => void }) {
  const t = useTranslations();
  const persons = scale === "persons";
  return (
    <div role="group" aria-labelledby="count" className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span id="count" className="text-lg font-semibold">{t(persons ? "shop.persons" : "recipe.batches")}</span>
      <div className="flex h-13 items-center rounded-full border border-input bg-card px-1">
        <Button type="button" variant="ghost" size="icon" aria-label={t(persons ? "shop.fewer" : "recipe.fewer")} disabled={value <= 1} onClick={() => onChange(value - 1)}><Minus aria-hidden /></Button>
        <output className="min-w-10 text-center text-xl font-semibold tabular-nums">{value}</output>
        <Button type="button" variant="ghost" size="icon" aria-label={t(persons ? "shop.more" : "recipe.more")} disabled={value >= 20} onClick={() => onChange(value + 1)}><Plus aria-hidden /></Button>
      </div>
    </div>
  );
}
