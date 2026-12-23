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
import { tasteSchema } from "@/lib/schemas";
import { AccountSection, PrivacySection } from "./account-sections";

export function ProfileView({ theme }: { theme: Theme }) {
  const t = useTranslations();
  const { ready, data } = useUserData();
  return (
    <div className="grid gap-12">
      <h1>{data.profile.nickname ? t("profile.hello", { name: data.profile.nickname }) : t("profile.title")}</h1>
      {ready && (
        <>
          <AccountSection />
          <TasteSection />
        </>
      )}
      <AppSettings initialTheme={theme} />
      {ready && <PrivacySection />}
    </div>
  );
}

function TasteSection() {
  const t = useTranslations();
  const format = useFormatter();
  const money = useMoney();
  const food = useFoodLabel();
  const { data: { profile: p, health } } = useUserData();
  const unknown = t("common.unknown");
  const words = (items: string[]) => (items.length ? format.list(items) : unknown);
  const yesNo = (value: boolean) => t(value ? "profile.on" : "profile.off");

  const rows: { label: string; value: string; note?: string; step: number }[] = [
    { label: t("guide.city"), value: p.city ?? unknown, step: 1 },
    { label: t("profile.goals"), value: words(p.goals.map((g) => t(`profile.goal.${g}`))), step: 2 },
    { label: t("profile.likes"), value: words(p.likes.map(food.entry)), step: 4 },
    { label: t("profile.dislikes"), value: words(p.dislikes.map(food.entry)), note: t("profile.dislikesNote"), step: 5 },
    { label: t("profile.allergies"), value: words((health?.allergies ?? []).map((a) => t(`allergens.${a}`))), note: t("profile.allergiesNote"), step: 6 },
    { label: t("profile.diets"), value: words((health?.diets ?? []).map((d) => t(`diets.${d}`))), step: 6 },
    { label: t("profile.budget"), value: p.monthlyBudget === null ? unknown : money(p.monthlyBudget), step: 7 },
    { label: t("profile.household"), value: p.householdSize?.toString() ?? unknown, step: 7 },
    { label: t("profile.stores"), value: words(p.stores), step: 7 },
    { label: t("guide.loyalty"), value: yesNo(p.loyaltyCards), step: 8 },
    { label: t("guide.alerts"), value: yesNo(p.dealAlerts), step: 8 },
  ];
  const edit = "inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4";

  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2>{t("profile.taste")}</h2>
        {p.onboardedAt ? (
          <Link href="/pruvodce?krok=3" className={edit}>{t("profile.editTastes")}</Link>
        ) : (
          <Button asChild><Link href="/pruvodce">{t("home.guideLink")}</Link></Button>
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
      <dl className="border-t">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[1fr_auto] items-center gap-x-6 border-b py-2 sm:grid-cols-[12rem_1fr_auto]">
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className="col-start-1 min-w-0 break-words sm:col-start-2">
              <p className="font-semibold">{r.value}</p>
              {r.note && <p className="text-muted-foreground">{r.note}</p>}
            </dd>
            <dd className="col-start-2 row-span-2 row-start-1 sm:col-start-3">
              <Link href={`/pruvodce?krok=${r.step}`} className={edit} aria-label={t("profile.editRow", { name: r.label })}>{t("profile.edit")}</Link>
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
    <section className="grid gap-6">
      <h2>{t("app")}</h2>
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
