"use client";

import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { setLocale, setTheme } from "@/app/actions";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import { useMoney } from "@/components/use-money";
import { sampleProfile } from "@/data/samples";
import { locales, themes, type Theme } from "@/i18n/config";
import { tasteSchema } from "@/lib/schemas";

export function ProfileView({ theme }: { theme: Theme }) {
  const t = useTranslations();
  const format = useFormatter();
  const money = useMoney();
  const p = sampleProfile;
  const words = (items: string[]) => (items.length ? format.list(items) : t("common.unknown"));

  const rows: { label: string; value: string; note?: string }[] = [
    { label: t("profile.goals"), value: words(p.goals.map((g) => t(`profile.goal.${g}`))) },
    { label: t("profile.likes"), value: words(p.likes.map((i) => t(`samples.ingredients.${i}`))) },
    { label: t("profile.dislikes"), value: words(p.dislikes.map((i) => t(`samples.ingredients.${i}`))), note: t("profile.dislikesNote") },
    { label: t("profile.allergies"), value: words(p.allergies.map((a) => t(`allergens.${a}`))), note: t("profile.allergiesNote") },
    { label: t("profile.budget"), value: p.monthlyBudget === null ? t("common.unknown") : money(p.monthlyBudget) },
    { label: t("profile.household"), value: p.householdSize === null ? t("common.unknown") : String(p.householdSize) },
    { label: t("profile.stores"), value: words(p.stores.map((s) => t(`samples.stores.${s}`))) },
  ];

  return (
    <div className="grid gap-12">
      <h1>{t("profile.title")}</h1>
      <AppSettings initialTheme={theme} />
      <section className="grid gap-6">
        <h2>{t("profile.taste")}</h2>
        <p className="max-w-prose text-muted-foreground">{t("profile.soon")}</p>
        <dl className="grid gap-x-12 gap-y-3 sm:grid-cols-2">
          {tasteSchema.options.map((taste) => (
            <div key={taste} className="grid grid-cols-[5rem_1fr] items-center gap-4">
              <dt className="font-semibold">{t(`tastes.${taste}`)}</dt>
              <dd className="flex gap-1">
                <span className="sr-only">{t("profile.scale", { value: p.tastes[taste] })}</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <span
                    key={n}
                    aria-hidden
                    className={`h-5 flex-1 rounded-sm border ${n <= p.tastes[taste] ? "border-primary bg-primary" : "border-input"}`}
                  />
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <dl className="border-t">
          {rows.map((r) => (
            <div key={r.label} className="grid gap-x-6 border-b py-3 sm:grid-cols-[12rem_1fr]">
              <dt className="text-muted-foreground">{r.label}</dt>
              <dd>
                <p className="font-semibold">{r.value}</p>
                {r.note && <p className="text-muted-foreground">{r.note}</p>}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

function AppSettings({ initialTheme }: { initialTheme: Theme }) {
  const t = useTranslations("profile");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [theme, setThemeState] = useState(initialTheme);

  const save = (action: () => Promise<void>) =>
    startTransition(async () => {
      await action();
      router.refresh();
    });

  return (
    <section className="grid gap-6">
      <h2>{t("app")}</h2>
      <ChoiceGroup legend={t("language")}>
        {locales.map((l) => (
          <Choice key={l} type="radio" name="language" checked={locale === l} disabled={pending} onChange={() => save(() => setLocale(l))}>
            <span lang={l}>{t(l)}</span>
          </Choice>
        ))}
      </ChoiceGroup>
      <ChoiceGroup legend={t("theme")}>
        {themes.map((value) => (
          <Choice
            key={value}
            type="radio"
            name="theme"
            checked={theme === value}
            onChange={() => {
              setThemeState(value);
              document.documentElement.dataset.theme = value;
              save(() => setTheme(value));
            }}
          >
            {t(value)}
          </Choice>
        ))}
      </ChoiceGroup>
    </section>
  );
}
