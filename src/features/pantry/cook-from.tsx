"use client";

import { Sparkles } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { suggestRescue, type PantryProblem } from "@/app/spiz/actions";
import { Plate } from "@/components/art";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { useRecipes } from "@/features/recipes/use-recipes";
import type { Plan } from "@/features/shopping/shopping-plan";
import { plateArt } from "@/lib/art";
import { aiToRaw } from "@/lib/ingredient-lines";
import { cookable, toRescue, usable, type Cookable, type PantryItem } from "@/lib/pantry";
import { buildShopping, recipeIds, recipeLines, type RawLine } from "@/lib/recipes";
import { normalizeText } from "@/lib/text";
import { usePantryFormat } from "./use-pantry";

const SHOWN = 4;
const short = (i: PantryItem) => i.name.split(",")[0]!;

/** Smí a chce to člověk jíst? O alergiích rozhoduje vždy kód, ne AI. */
function useAllowed() {
  const { data: { profile, health } } = useUserData();
  return (raw: RawLine[]) => buildShopping(raw, 1, profile, health).every((l) => !l.disliked && l.allergens.length + l.diets.length === 0);
}

/** Vlastní recepty i vestavěná jídla v pořadí, v jakém je kvůli datům uvařit. */
export function useCookable(items: PantryItem[]) {
  const names = useTranslations("dishes");
  const { today, data: { profile } } = useUserData();
  const recipes = useRecipes();
  const allowed = useAllowed();
  const disliked = new Set(profile.dislikes.map((d) => normalizeText(d.label)));
  const dishes = items.length === 0 ? [] : [
    ...recipes.map((r) => ({ key: r.id, name: r.name, raw: r.raw, href: `/recepty#${r.id}` })),
    ...recipeIds.map((id) => ({ key: id as string, name: names(id), raw: recipeLines(id), href: `/nakoupit?jidlo=${id}` })),
  ].filter((d) => !disliked.has(normalizeText(d.name)) && allowed(d.raw));
  return cookable(dishes, items, today);
}

type Idea = { name: string; raw: RawLine[]; steps: string };

/** Co uvařit, aby se nic nevyhodilo. Na co recept není, na to ho na požádání navrhne AI. */
export function CookFrom({ items, onPlan }: { items: PantryItem[]; onPlan: (plan: Plan) => void }) {
  const t = useTranslations("pantry");
  const format = useFormatter();
  const { today, data: { profile } } = useUserData();
  const allowed = useAllowed();
  const show = usePantryFormat();
  const found = useCookable(items);
  const urgent = useMemo(() => toRescue(items, today), [items, today]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<PantryProblem | "filtered" | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const shown = found.slice(0, SHOWN);
  const left = urgent.filter((i) => !shown.some((c) => c.rescues.includes(i)));
  if (!shown.length && !urgent.length) return null;

  const ask = async () => {
    setProblem(null);
    setBusy(true);
    // Napřed to, na co nic nemáme, ať AI neopakuje vlastní recepty.
    const first = [...left, ...urgent.filter((i) => !left.includes(i))].slice(0, 8);
    const others = items.filter((i) => usable(i, today) && !first.includes(i)).slice(0, 40);
    const answer = await suggestRescue({ urgent: first.map(short), others: others.map(short) }).catch(() => ({ ok: false as const, reason: "failed" as const }));
    setBusy(false);
    if (!answer.ok) return setProblem(answer.reason);
    const next = answer.dishes.map((d) => ({ name: d.name, steps: d.steps, raw: d.ingredients.map(aiToRaw) })).filter((d) => allowed(d.raw));
    setIdeas(next);
    if (!next.length) setProblem("filtered");
  };
  const ranked = cookable(ideas, items, today);
  /** Návrh, ve kterém jsme zásoby nepoznali, se nesmí ztratit. */
  const offered = [...ranked, ...ideas.filter((d) => !ranked.some((r) => r.dish === d)).map((dish): Cookable<Idea> => ({ dish, have: 0, total: 0, rescues: [] }))];
  const why = ({ have, total, rescues }: Cookable<unknown>) => (
    <>
      {rescues.length > 0 && <span className="block font-semibold text-primary">{t("cook.rescues", { list: format.list(rescues.slice(0, 3).map((r) => `${short(r)} (${show.deadline(r, today)})`)) })}</span>}
      {total > 0 && <span className="block text-muted-foreground">{t("cook.have", { have, total })}</span>}
    </>
  );
  const card = "flex h-full w-full items-center gap-4 rounded-lg bg-card p-3 text-left hover:bg-accent";

  return (
    <section className="grid gap-3">
      <h2>{t(urgent.length ? "cook.title" : "cook.any")}</h2>
      {shown.length > 0 && (
        <ol className="grid gap-3 sm:grid-cols-2">
          {shown.map((c) => (
            <li key={c.dish.key}>
              <Link href={c.dish.href} className={card}>
                <Plate art={plateArt(c.dish.name, c.dish.raw)} className="size-18" />
                <span className="min-w-0 leading-snug"><strong className="block text-lg break-words">{c.dish.name}</strong>{why(c)}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      {shown.length > 0 && urgent.length > 0 && <p className="text-muted-foreground">{t("cook.note")}</p>}
      {left.length > 0 && <p className="font-semibold">{t("cook.left", { list: format.list(left.slice(0, 5).map((i) => `${short(i)} (${show.deadline(i, today)})`)) })}</p>}
      {urgent.length > 0 && (
        <div className="grid justify-items-start gap-3">
          <Button variant="outline" className="h-auto min-h-13 whitespace-normal" disabled={busy} onClick={ask}><Sparkles aria-hidden />{t(ideas.length ? "cook.again" : "cook.ask")}</Button>
          <div role="status" className="empty:hidden">
            {busy && <p className="font-semibold">{t("cook.thinking")}</p>}
            {problem && <p className="font-semibold">{t(`cook.${problem}`)}</p>}
          </div>
          <p className="max-w-prose text-muted-foreground">{t("cook.ideasNote")}</p>
        </div>
      )}
      {offered.length > 0 && (
        <>
          <h3>{t("cook.ideas")}</h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {offered.map((c) => (
              <li key={c.dish.name}>
                <button type="button" className={card} onClick={() => onPlan({ name: c.dish.name, raw: c.dish.raw, steps: c.dish.steps || undefined, ai: "dish", scale: "persons", count: profile.householdSize ?? 2 })}>
                  <Plate art={plateArt(c.dish.name, c.dish.raw)} className="size-18" />
                  <span className="min-w-0 leading-snug"><strong className="block text-lg break-words">{c.dish.name}</strong>{why(c)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
