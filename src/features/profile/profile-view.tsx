"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { setLocale, setTheme } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import { useFoodLabel } from "@/components/use-food-label";
import { useMoney } from "@/components/use-money";
import { useUserData } from "@/components/user-data";
import { locales, themes, type Locale, type Theme } from "@/i18n/config";
import type { SectionId } from "@/features/onboarding/sections";
import { tasteSchema, type FoodEntry } from "@/lib/schemas";
import { AccountSection, PrivacySection } from "./account-sections";

export function ProfileView({ theme }: { theme: Theme }) {
  const t = useTranslations();
  const { ready, data } = useUserData();
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1>{t("profile.title")}</h1>
        {data.profile.nickname && <p className="text-lg break-words text-muted-foreground">{data.profile.nickname}</p>}
      </div>
      {/* Všechno najednou, ať nastavení neuskočí, až se data načtou. */}
      {ready && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem] xl:grid-rows-[auto_auto_1fr]">
          <AccountSection />
          <TasteSection />
          <AppSettings initialTheme={theme} />
          <PrivacySection />
        </div>
      )}
    </div>
  );
}

const isIngredient = (e: FoodEntry) => e.kind === "ingredient";

function TasteSection() {
  const t = useTranslations();
  const format = useFormatter();
  const money = useMoney();
  const food = useFoodLabel();
  const { data: { profile: p, health } } = useUserData();
  const unknown = t("common.unknown");
  const words = (items: string[]) => (items.length ? format.list(items) : unknown);
  const yesNo = (value: boolean) => t(value ? "profile.on" : "profile.off");

  const lovedFood = p.likes.filter((e) => e.love && isIngredient(e));

  const rows: { label: string; value: string; note?: string; section: SectionId }[] = [
    { label: t("guide.city"), value: p.city ?? unknown, section: "about" },
    { label: t("profile.goals"), value: words(p.goals.map((g) => t(`profile.goal.${g}`))), section: "goals" },
    { label: t("profile.brands"), value: words(p.brands.map((b) => `${b.item}: ${b.brand}`)), section: "brands" },
    { label: t("profile.lovesDish"), value: words(p.likes.filter((e) => e.love && !isIngredient(e)).map(food.entry)), section: "dishes" },
    ...(lovedFood.length ? [{ label: t("profile.lovesFood"), value: words(lovedFood.map(food.entry)), section: "ingredients" as const }] : []),
    { label: t("profile.likesFood"), value: words(p.likes.filter((e) => !e.love && isIngredient(e)).map(food.entry)), section: "ingredients" },
    { label: t("profile.dislikesFood"), value: words(p.dislikes.filter(isIngredient).map(food.entry)), section: "ingredients" },
    { label: t("profile.likesDish"), value: words(p.likes.filter((e) => !e.love && !isIngredient(e)).map(food.entry)), section: "dishes" },
    { label: t("profile.dislikesDish"), value: words(p.dislikes.filter((e) => !isIngredient(e)).map(food.entry)), note: t("profile.dislikesNote"), section: "dishes" },
    { label: t("profile.allergies"), value: words((health?.allergies ?? []).map((a) => t(`allergens.${a}`))), note: t("profile.allergiesNote"), section: "health" },
    { label: t("profile.diets"), value: words((health?.diets ?? []).map((d) => t(`diets.${d}`))), section: "health" },
    { label: t("profile.budget"), value: p.monthlyBudget === null ? unknown : money(p.monthlyBudget), section: "shopping" },
    { label: t("profile.household"), value: p.householdSize?.toString() ?? unknown, section: "shopping" },
    { label: t("profile.stores"), value: words(p.stores), section: "shopping" },
    { label: t("guide.loyalty"), value: yesNo(p.loyaltyCards), section: "deals" },
    { label: t("guide.alerts"), value: yesNo(p.dealAlerts), section: "deals" },
  ];
  const edit = "inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4";

  return (
    <section className="grid gap-5 rounded-xl bg-card p-5 sm:p-6 xl:col-start-1 xl:row-span-3 xl:row-start-1">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2>{t("profile.taste")}</h2>
        {p.onboardedAt ? (
          <Link href="/pruvodce?sekce=tastes" className={edit}>{t("profile.editTastes")}</Link>
        ) : (
          <Button asChild><Link href="/pruvodce">{t("account.toGuide")}</Link></Button>
        )}
      </div>
      <dl className="grid gap-x-12 gap-y-3 sm:grid-cols-2">
        {tasteSchema.options.map((taste) => {
          const level = p.tastes[taste];
          return (
            <div key={taste} className="grid grid-cols-[5rem_1fr] items-center gap-4">
              <dt className="font-semibold">{t(`tastes.${taste}`)}</dt>
              {level === undefined ? (
                <dd className="text-muted-foreground">{unknown}</dd>
              ) : (
                <dd className="flex gap-1">
                  <span className="sr-only">{t("profile.scale", { value: level })}</span>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span key={n} aria-hidden className={`h-5 flex-1 rounded-sm border ${n <= level ? "border-primary bg-primary" : "border-input"}`} />
                  ))}
                </dd>
              )}
            </div>
          );
        })}
      </dl>
      <dl className="-mb-2 border-t">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[1fr_auto] items-center gap-x-6 border-b py-2 last:border-b-0 sm:grid-cols-[12rem_1fr_auto]">
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className="col-start-1 min-w-0 break-words sm:col-start-2">
              <p className="font-semibold">{r.value}</p>
              {r.note && <p className="text-muted-foreground">{r.note}</p>}
            </dd>
            <dd className="col-start-2 row-span-2 row-start-1 sm:col-start-3 sm:row-span-1">
              <Link href={`/pruvodce?sekce=${r.section}`} prefetch={false} className={edit} aria-label={t("profile.editRow", { name: r.label })}>{t("profile.edit")}</Link>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function AppSettings({ initialTheme }: { initialTheme: Theme }) {
  const t = useTranslations("profile");
  const locale = useLocale();
  const router = useRouter();
  const { account, data, saveProfile } = useUserData();
  const [pending, startTransition] = useTransition();
  const [theme, setThemeState] = useState(initialTheme);

  const save = (action: () => Promise<void>) =>
    startTransition(async () => {
      await action();
      router.refresh();
    });

  /** U účtu se jazyk uloží i do profilu, aby platil na všech zařízeních. */
  const changeLocale = (l: Locale) =>
    save(async () => {
      await setLocale(l);
      if (account && data.profile.onboardedAt) await saveProfile({ language: l });
    });

  return (
    <section className="grid gap-5 rounded-xl bg-card p-5 sm:p-6">
      <h2>{t("app")}</h2>
      <p><Link href="/instalace" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("install")}</Link></p>
      <ChoiceGroup legend={t("language")}>
        {locales.map((l) => (
          <Choice key={l} type="radio" name="language" checked={locale === l} disabled={pending} onChange={() => changeLocale(l)}>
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
