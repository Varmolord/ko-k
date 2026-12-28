"use client";

import { Ban, Heart, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { suggestDish } from "@/app/nakoupit/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFoodLabel } from "@/components/use-food-label";
import { useUserData } from "@/components/user-data";
import { matchFood } from "@/lib/foods";
import { buildShopping, clovesToGrams, findRecipe, parseDish, recipeIds, recipeLines, type RawLine, type ShoppingLine } from "@/lib/recipes";
import { categorySchema } from "@/lib/schemas";
import { normalizeText } from "@/lib/text";
import { cn } from "@/lib/utils";
import { AiNotice, AiProblemMessage, type Problem } from "./ai-messages";

type Plan = { name: string; raw: RawLine[]; fromAi: boolean };

export function DishMode() {
  const t = useTranslations("shop");
  const names = useTranslations("dishes");
  const { data: { profile, health } } = useUserData();
  const [text, setText] = useState("");
  const [persons, setPersons] = useState(profile.householdSize ?? 2);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [state, setState] = useState<"idle" | "pending" | Problem>("idle");
  const result = useRef<HTMLHeadingElement>(null);

  const rated = (list: typeof profile.likes) => new Set(list.map((e) => normalizeText(e.label)));
  const liked = rated(profile.likes);
  const disliked = rated(profile.dislikes);
  const favourites = profile.likes.filter((e) => e.love && e.kind === "dish");
  const favouriteRecipes = favourites.map((e) => findRecipe(e.label));
  const quick = recipeIds
    .filter((id) => !favouriteRecipes.includes(id) && !disliked.has(normalizeText(names(id))))
    .sort((a, b) => Number(liked.has(normalizeText(names(b)))) - Number(liked.has(normalizeText(names(a)))))
    .slice(0, 8);

  const show = (next: Plan) => {
    setPlan(next);
    setState("idle");
    requestAnimationFrame(() => result.current?.focus());
  };
  const prepare = async (typed: string) => {
    const { dish, persons: count } = parseDish(typed);
    if (dish.length < 2) return;
    if (count) setPersons(count);
    setText(dish);
    setPlan(null);
    const recipe = findRecipe(dish);
    if (recipe) return show({ name: names(recipe), raw: recipeLines(recipe), fromAi: false });
    setState("pending");
    const answer = await suggestDish(dish).catch(() => ({ ok: false as const, reason: "failed" as const }));
    if (!answer.ok) return setState(answer.reason);
    show({
      name: answer.dish.dish,
      fromAi: true,
      raw: answer.dish.ingredients.map((i) => {
        const match = matchFood(i.name);
        return clovesToGrams({
          ingredient: match.type === "ingredient" ? match.id : null,
          name: i.name, perPerson: i.amountPerPerson, unit: i.unit, category: i.category, allergens: i.allergens,
        });
      }),
    });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void prepare(text);
  };

  return (
    <div className="grid gap-8">
      <form onSubmit={submit} className="grid max-w-2xl gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="grid gap-1 text-lg font-semibold">
          {t("dish.label")}
          <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder={t("dish.placeholder")} className="h-13 text-lg font-normal" />
        </label>
        <div role="group" aria-labelledby="persons" className="grid gap-1">
          <span id="persons" className="text-lg font-semibold">{t("persons")}</span>
          <div className="flex h-13 items-center rounded-md border border-input bg-card">
            <Button type="button" variant="ghost" size="icon" aria-label={t("fewer")} disabled={persons <= 1} onClick={() => setPersons(persons - 1)}><Minus aria-hidden /></Button>
            <output className="min-w-10 text-center text-xl font-semibold tabular-nums">{persons}</output>
            <Button type="button" variant="ghost" size="icon" aria-label={t("more")} disabled={persons >= 20} onClick={() => setPersons(persons + 1)}><Plus aria-hidden /></Button>
          </div>
        </div>
        <Button type="submit" className="h-13 text-lg sm:col-span-2 sm:justify-self-start" disabled={state === "pending"}>
          {t(state === "pending" ? "working" : "dish.submit")}
        </Button>
      </form>

      <div role="status">{state !== "idle" && state !== "pending" && <AiProblemMessage problem={state} kind="dish" />}</div>

      {plan ? (
        <ShoppingPlan key={plan.name} plan={plan} persons={persons} lines={buildShopping(plan.raw, persons, profile, health)} headingRef={result} onAgain={() => { setPlan(null); setText(""); }} />
      ) : (
        <section className="grid gap-3">
          {favourites.length > 0 && (
            <>
              <h2 className="text-2xl">{t("dish.favourites")}</h2>
              <ul className="mb-3 flex flex-wrap gap-2">
                {favourites.map((e) => (
                  <li key={e.label}>
                    <Button variant="outline" className="h-auto min-h-11 rounded-full border-2 border-primary py-1.5 whitespace-normal" onClick={() => prepare(e.label)}>
                      <Heart className="fill-current text-primary" aria-hidden />{e.label}
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h2 className="text-2xl">{t("dish.quick")}</h2>
          <ul className="flex flex-wrap gap-2">
            {quick.map((id) => (
              <li key={id}>
                <Button variant="outline" className="rounded-full" onClick={() => prepare(names(id))}>{names(id)}</Button>
              </li>
            ))}
          </ul>
          <AiNotice kind="dish" />
        </section>
      )}
    </div>
  );
}

function ShoppingPlan({ plan, persons, lines, headingRef, onAgain }: {
  plan: Plan; persons: number; lines: ShoppingLine[]; headingRef: React.Ref<HTMLHeadingElement>; onAgain: () => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const food = useFoodLabel();
  const { addDish } = useUserData();
  /** Co uživatel sám přepnul. Jinak platí výchozí: vše kromě toho, co nemá rád. */
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<number | null>(null);

  const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const name = (l: ShoppingLine) => capital(l.ingredient ? food.ingredient(l.ingredient) : l.name);
  const banned = (l: ShoppingLine) => l.allergens.length + l.diets.length > 0;
  const checked = (l: ShoppingLine) => !banned(l) && (changed[l.key] ?? !l.disliked);
  const chosen = lines.filter(checked);
  const sorted = categorySchema.options.flatMap((c) => lines.filter((l) => l.category === c));
  const amount = (l: ShoppingLine) => t(`shop.unit.${l.unit}`, { amount: l.amount });

  const add = () => {
    addDish(capital(plan.name), chosen.map((l) => ({ name: name(l), category: l.category, amount: l.need, unit: l.unit })));
    setAdded(chosen.length);
  };

  if (added !== null) {
    return (
      <section role="status" className="grid justify-items-start gap-4">
        <h2>{t("shop.added", { count: added })}</h2>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href="/seznam">{t("shop.openList")}</Link></Button>
          <Button variant="outline" onClick={onAgain}>{t("shop.dish.another")}</Button>
        </div>
      </section>
    );
  }

  return (
    <section className="grid gap-5">
      <div className="grid gap-2">
        <h2 ref={headingRef} tabIndex={-1} className="text-4xl outline-none">{t("shop.dish.result", { dish: capital(plan.name), persons })}</h2>
        <p className="max-w-prose">{t("shop.dish.resultHint")}</p>
        {plan.fromAi && <p className="max-w-prose font-semibold">{t("shop.dish.aiWarning")}</p>}
      </div>
      <ul className="border-t-4 border-rail">
        {sorted.map((l) => (
          <li key={l.key} className="border-b">
            {banned(l) ? (
              <div className="flex items-start gap-3 py-3">
                <Ban className="size-6 shrink-0 text-destructive" aria-hidden />
                <div>
                  <p className="text-lg text-muted-foreground line-through">{name(l)}</p>
                  <p className="font-semibold text-destructive">
                    {t("shop.banned", { list: format.list([...l.allergens.map((a) => t(`allergens.${a}`)), ...l.diets.map((d) => t(`diets.${d}`))]) })}
                  </p>
                </div>
              </div>
            ) : (
              <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                <input
                  type="checkbox" checked={checked(l)} className="size-6 shrink-0 accent-primary"
                  onChange={(e) => setChanged({ ...changed, [l.key]: e.target.checked })}
                />
                <span className="min-w-0 flex-1">
                  <span className={cn("text-lg", !checked(l) && "text-muted-foreground")}>{name(l)}</span>
                  {l.disliked && <span className="block text-muted-foreground">{t("shop.disliked")}</span>}
                </span>
                <span className="shrink-0 text-lg tabular-nums">{amount(l)}</span>
              </label>
            )}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">{t("shop.checkLabel")}</p>
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] flex flex-wrap gap-3 bg-background py-3 lg:bottom-0">
        <Button className="h-13 text-lg" disabled={chosen.length === 0} onClick={add}>{t("shop.addCount", { count: chosen.length })}</Button>
        <Button variant="ghost" className="h-13" onClick={onAgain}>{t("shop.dish.another")}</Button>
      </div>
    </section>
  );
}
