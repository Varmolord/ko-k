"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { setLocale } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { CheckRow } from "@/components/ui/check-row";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import { locales, type Locale } from "@/i18n/config";
import type { IngredientId } from "@/lib/foods";
import { allergenSchema, dietSchema, goalSchema, tasteSchema, type Profile, type UserData } from "@/lib/schemas";
import { FoodEditor } from "./food-editor";

const STEPS = 8;
const titles = ["about", "goals", "tastes", "likes", "dislikes", "health", "shopping", "deals"] as const;
const levels = [0, 1, 2, 3, 4, 5] as const;
const chains = ["Albert", "Billa", "COOP", "Globus", "Kaufland", "Lidl", "Penny", "Tesco", "dm", "Rossmann", "Teta"];
const likeIdeas: IngredientId[] = ["tomato", "chickpea", "garlic", "ginger", "mushroom", "avocado", "cabbage", "blueberry", "cocoa"];
const dislikeIdeas: IngredientId[] = ["dill", "onion", "mushroom", "olive", "coriander", "liver", "tripe", "blueCheese", "eggplant"];

const toggle = <T,>(all: T[], value: T) => (all.includes(value) ? all.filter((v) => v !== value) : [...all, value]);
const text = (value: string) => value.trim() || null;
/** Prázdné nebo neplatné číslo zůstává neuvedené. */
const integer = (value: string, min: number, max: number) => {
  const n = Number(value);
  return value.trim() && Number.isInteger(n) && n >= min && n <= max ? n : null;
};

export function GuideView({ step }: { step: number }) {
  const { ready, data } = useUserData();
  // Rozepsaný krok začíná z uložených dat, proto čeká na jejich načtení.
  return ready ? <Step key={step} step={step} data={data} /> : null;
}

function Step({ step, data }: { step: number; data: UserData }) {
  const t = useTranslations("guide");
  const all = useTranslations();
  const locale = useLocale() as Locale;
  const router = useRouter();
  const { saveProfile, saveHealth } = useUserData();
  const [draft, setDraft] = useState<Profile>(data.profile);
  const [language, setLanguage] = useState(locale);
  const [store, setStore] = useState("");
  const [budget, setBudget] = useState(draft.monthlyBudget?.toString() ?? "");
  const [household, setHousehold] = useState(draft.householdSize?.toString() ?? "");
  const [allergies, setAllergies] = useState(data.health?.allergies ?? []);
  const [diets, setDiets] = useState(data.health?.diets ?? []);
  const [consent, setConsent] = useState(data.health !== null);
  const [error, setError] = useState<"save" | "consent" | null>(null);
  const [pending, setPending] = useState(false);

  const last = step === STEPS;
  const set = (patch: Partial<Profile>) => setDraft((d) => ({ ...d, ...patch }));
  const next = () => router.push(last ? "/profil" : `/pruvodce?krok=${step + 1}`);

  const patches: Record<number, () => Partial<Profile>> = {
    1: () => ({ nickname: draft.nickname, city: draft.city, language }),
    2: () => ({ goals: draft.goals }),
    3: () => ({ tastes: draft.tastes }),
    4: () => ({ likes: draft.likes }),
    5: () => ({ dislikes: draft.dislikes }),
    7: () => ({ monthlyBudget: integer(budget, 0, 1_000_000), householdSize: integer(household, 1, 20), stores: draft.stores }),
    8: () => ({ loyaltyCards: draft.loyaltyCards, dealAlerts: draft.dealAlerts, onboardedAt: new Date().toISOString() }),
  };

  const save = async () => {
    setError(null);
    const anyHealth = allergies.length + diets.length > 0;
    if (step === 6 && anyHealth && !consent) return setError("consent");
    setPending(true);
    let ok = true;
    if (step === 6) {
      if (anyHealth || data.health) ok = await saveHealth(anyHealth ? { allergies, diets } : null);
    } else {
      ok = await saveProfile(patches[step]!());
    }
    if (ok && step === 1 && language !== locale) {
      await setLocale(language);
      router.refresh();
    }
    setPending(false);
    if (ok) next();
    else setError("save");
  };
  const skip = async () => {
    if (last) await saveProfile({ onboardedAt: new Date().toISOString() });
    next();
  };

  const bodies: Record<number, ReactNode> = {
    1: (
      <div className="grid max-w-md gap-5">
        <label className="grid gap-1 font-semibold">
          {t("nickname")}
          <Input value={draft.nickname ?? ""} onChange={(e) => set({ nickname: e.target.value })} onBlur={() => set({ nickname: text(draft.nickname ?? "") })} maxLength={60} autoComplete="nickname" className="font-normal" />
        </label>
        <ChoiceGroup legend={all("profile.language")}>
          {locales.map((l) => (
            <Choice key={l} type="radio" name="language" checked={language === l} onChange={() => setLanguage(l)}>
              <span lang={l}>{all(`profile.${l}`)}</span>
            </Choice>
          ))}
        </ChoiceGroup>
        <label className="grid gap-1 font-semibold">
          {t("city")}
          <Input value={draft.city ?? ""} onChange={(e) => set({ city: e.target.value })} onBlur={() => set({ city: text(draft.city ?? "") })} maxLength={80} className="font-normal" />
          <span className="font-normal text-muted-foreground">{t("cityWhy")}</span>
        </label>
      </div>
    ),
    2: (
      <ChoiceGroup legend={t("goalsLegend")}>
        {goalSchema.options.map((g) => (
          <Choice key={g} type="checkbox" checked={draft.goals.includes(g)} onChange={() => set({ goals: toggle(draft.goals, g) })}>
            {all(`profile.goal.${g}`)}
          </Choice>
        ))}
      </ChoiceGroup>
    ),
    3: (
      <div className="grid gap-5 lg:grid-cols-2 lg:gap-x-12">
        {tasteSchema.options.map((taste) => (
          <fieldset key={taste}>
            <legend className="mb-1 font-semibold">{all(`tastes.${taste}`)}</legend>
            <div className="flex max-w-sm gap-1">
              {levels.map((n) => (
                <label key={n} className="relative flex-1 cursor-pointer">
                  <input
                    type="radio" name={taste} checked={draft.tastes[taste] === n}
                    aria-label={all("profile.scale", { value: n })}
                    onChange={() => set({ tastes: { ...draft.tastes, [taste]: n } })}
                    className="peer absolute inset-0 size-full cursor-pointer opacity-0"
                  />
                  <span className="pointer-events-none grid h-11 place-items-center rounded-md border border-input bg-card font-semibold peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-focus-visible:outline-solid">
                    {n}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    ),
    4: <FoodEditor value={draft.likes} onChange={(likes) => set({ likes })} suggestions={likeIdeas} label={all("profile.likes")} />,
    5: <FoodEditor value={draft.dislikes} onChange={(dislikes) => set({ dislikes })} suggestions={dislikeIdeas} label={all("profile.dislikes")} />,
    6: (
      <div className="grid gap-6">
        <ChoiceGroup legend={all("profile.allergies")}>
          {allergenSchema.options.map((a) => (
            <Choice key={a} type="checkbox" checked={allergies.includes(a)} onChange={() => setAllergies(toggle(allergies, a))}>
              {all(`allergens.${a}`)}
            </Choice>
          ))}
        </ChoiceGroup>
        <p className="max-w-prose">{t("otherAllergy")}</p>
        <ChoiceGroup legend={all("profile.diets")}>
          {dietSchema.options.map((d) => (
            <Choice key={d} type="checkbox" checked={diets.includes(d)} onChange={() => setDiets(toggle(diets, d))}>
              {all(`diets.${d}`)}
            </Choice>
          ))}
        </ChoiceGroup>
        <div className="max-w-prose rounded-md border-2 border-input bg-card px-4 py-2">
          <CheckRow checked={consent} onChange={(e) => setConsent(e.target.checked)} note={t("healthConsentNote")}>
            <span className="font-semibold">{t("healthConsent")}</span>
          </CheckRow>
        </div>
      </div>
    ),
    7: (
      <div className="grid gap-6">
        <div className="grid max-w-md gap-5 sm:grid-cols-2">
          <label className="grid content-start gap-1 font-semibold">
            {t("budget")}
            <Input type="number" inputMode="numeric" min={0} max={1000000} value={budget} onChange={(e) => setBudget(e.target.value)} className="font-normal" />
          </label>
          <label className="grid content-start gap-1 font-semibold">
            {all("profile.household")}
            <Input type="number" inputMode="numeric" min={1} max={20} value={household} onChange={(e) => setHousehold(e.target.value)} className="font-normal" />
          </label>
        </div>
        <ChoiceGroup legend={all("profile.stores")}>
          {[...new Set([...chains, ...draft.stores])].map((s) => (
            <Choice key={s} type="checkbox" checked={draft.stores.includes(s)} onChange={() => set({ stores: toggle(draft.stores, s) })}>{s}</Choice>
          ))}
        </ChoiceGroup>
        <form
          className="flex max-w-md items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = store.trim();
            if (name && !draft.stores.includes(name) && draft.stores.length < 30) set({ stores: [...draft.stores, name] });
            setStore("");
          }}
        >
          <label className="grid min-w-0 flex-1 gap-1 font-semibold">
            {t("otherStore")}
            <Input value={store} onChange={(e) => setStore(e.target.value)} maxLength={60} className="font-normal" />
          </label>
          <Button type="submit" variant="outline">{t("add")}</Button>
        </form>
      </div>
    ),
    8: (
      <div className="grid max-w-prose gap-2">
        <CheckRow checked={draft.loyaltyCards} onChange={(e) => set({ loyaltyCards: e.target.checked })} note={t("loyaltyNote")}>
          <span className="font-semibold">{t("loyalty")}</span>
        </CheckRow>
        <CheckRow checked={draft.dealAlerts} onChange={(e) => set({ dealAlerts: e.target.checked })} note={t("alertsNote")}>
          <span className="font-semibold">{t("alerts")}</span>
        </CheckRow>
      </div>
    ),
  };
  const title = titles[step - 1]!;

  return (
    <div className="grid gap-8">
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <p>{t("progress", { step, total: STEPS })}</p>
          <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("later")}</Link>
        </div>
        <div aria-hidden className="flex gap-1">
          {titles.map((key, i) => <span key={key} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-primary" : "bg-rail"}`} />)}
        </div>
      </div>
      <div className="grid gap-3">
        <h1>{t(`${title}.title`)}</h1>
        <p className="max-w-prose">{t(`${title}.why`)}</p>
      </div>
      {bodies[step]}
      <div role="alert">
        {error && <p className="font-semibold text-destructive">{t(error === "save" ? "saveError" : "consentError")}</p>}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending} onClick={save}>{t(last ? "finish" : "next")}</Button>
        <Button disabled={pending} variant="outline" onClick={skip}>{t("skip")}</Button>
        {step > 1 && (
          <Button asChild variant="ghost">
            <Link href={`/pruvodce?krok=${step - 1}`}>{t("back")}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
