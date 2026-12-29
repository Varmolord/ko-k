"use client";

import { useTranslations } from "next-intl";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import { bodyGoals, otherGoals } from "@/lib/goals";
import type { Goal } from "@/lib/schemas";

/** Cíle a hned pod nimi, co která volba v aplikaci změní. */
export function GoalPicker({ value, onChange }: { value: Goal[]; onChange: (value: Goal[]) => void }) {
  const t = useTranslations("guide.goals");
  const name = useTranslations("profile.goal");
  const body = bodyGoals.find((g) => value.includes(g)) ?? null;
  const rest = value.filter((g) => !(bodyGoals as readonly Goal[]).includes(g));
  const chosen = [...(body ? [body] : []), ...otherGoals.filter((g) => value.includes(g))];
  return (
    <div className="grid gap-6">
      <ChoiceGroup legend={t("body")}>
        <Choice type="radio" name="postava" checked={body === null} onChange={() => onChange(rest)}>{t("bodyNone")}</Choice>
        {bodyGoals.map((g) => <Choice key={g} type="radio" name="postava" checked={body === g} onChange={() => onChange([...rest, g])}>{name(g)}</Choice>)}
      </ChoiceGroup>
      <ChoiceGroup legend={t("other")}>
        {otherGoals.map((g) => (
          <Choice key={g} type="checkbox" checked={value.includes(g)} onChange={() => onChange(value.includes(g) ? value.filter((x) => x !== g) : [...value, g])}>{name(g)}</Choice>
        ))}
      </ChoiceGroup>
      <div role="status" className="empty:hidden">
        {chosen.length > 0 && (
          <dl className="grid max-w-prose gap-3 rounded-lg bg-background px-5 py-4">
            {chosen.map((g) => <div key={g}><dt className="font-semibold first-letter:uppercase">{name(g)}</dt><dd className="text-muted-foreground">{t(`effect.${g}`)}</dd></div>)}
          </dl>
        )}
      </div>
      <p className="max-w-prose text-muted-foreground">{t("note")}</p>
    </div>
  );
}
