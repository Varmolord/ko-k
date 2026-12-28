"use client";

import { Ban, Check, Heart, Plus, ShieldAlert, ThumbsDown, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { suggestIdeas } from "@/app/nakoupit/actions";
import { Package } from "@/components/shelf/package";
import { Button } from "@/components/ui/button";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { useFoodLabel } from "@/components/use-food-label";
import { useUserData } from "@/components/user-data";
import { foodIdeas } from "@/data/ideas";
import type { AiIdeas } from "@/lib/ai";
import { allergensInText, dietConflicts } from "@/lib/allergens";
import { matchFood } from "@/lib/foods";
import { recommend } from "@/lib/matching";
import { cravingSchema, dietSchema, type Craving, type FoodEntry, type FoodIdea } from "@/lib/schemas";
import { couponStatus } from "@/lib/coupons";
import type { WalletCoupon } from "@/lib/deals";
import { normalizeText } from "@/lib/text";
import { AiNotice, AiProblemMessage, type Problem } from "./ai-messages";
import { RealProducts } from "./real-products";

type Rating = "love" | "like" | "dislike" | "never";
type Texts = { name: string; description: string; search: string };
type AiList = { ideas: FoodIdea[]; texts: Map<string, Texts> };

const packs: Partial<Record<FoodIdea["category"], FoodIdea["pack"]>> = {
  dairy: { shape: "tub", color: "#3b7fb5", accent: "#eaf5ff" },
  drinks: { shape: "bottle", color: "#4f8f86", accent: "#e9fff9" },
  pantry: { shape: "jar", color: "#a35a2a", accent: "#fff0dc" },
  produce: { shape: "bag", color: "#4d8a3f", accent: "#efffe6" },
};
const defaultPack: FoodIdea["pack"] = { shape: "bag", color: "#7a4a8c", accent: "#f6e9ff" };

/** Návrhy AI projdou stejným filtrem jako vestavěné. Alergeny z textu se k těm od AI přičtou. */
function fromAi(items: AiIdeas["items"]): AiList {
  const texts = new Map<string, Texts>();
  const ideas = items.map((item, i): FoodIdea => {
    const id = `ai-${i}`;
    const words = [item.name, ...item.mainIngredients].join(", ");
    const allergens = [...new Set([...item.allergens, ...allergensInText(words)])];
    const conflicts = dietConflicts(words, allergens);
    texts.set(id, { name: item.name, description: item.reason, search: item.search });
    return {
      id, category: item.category, pack: packs[item.category] ?? defaultPack, cravings: [], tastes: {},
      ingredients: item.mainIngredients.map((name) => {
        const match = matchFood(name);
        return match.type === "ingredient" ? match.id : name;
      }),
      // Prázdný seznam od AI není důkaz, že potravina alergeny nemá.
      allergens: allergens.length ? allergens : null,
      suitableFor: dietSchema.options.filter((d) => !conflicts.includes(d)),
    };
  });
  return { ideas, texts };
}

export function CravingMode({ craving: initial }: { craving: Craving | null }) {
  const t = useTranslations();
  const format = useFormatter();
  const { data: { profile, health }, saveProfile, wallet, today } = useUserData();
  const [craving, setCraving] = useState(initial);
  const [text, setText] = useState("");
  const [ai, setAi] = useState<AiList | null>(null);
  const [state, setState] = useState<"idle" | "pending" | Problem>("idle");
  const [change, setChange] = useState<{ kind: Rating | "undone"; name: string; before: Pick<typeof profile, "likes" | "dislikes"> } | null>(null);

  const textsOf = (idea: FoodIdea): Texts =>
    ai?.texts.get(idea.id) ?? {
      name: t(`samples.products.${idea.id}.name`),
      description: t(`samples.products.${idea.id}.description`),
      search: t(`samples.products.${idea.id}.term`),
    };
  const deals = wallet.filter((i): i is WalletCoupon => i.kind === "coupon" && ["active", "expiring"].includes(couponStatus(i, today)));
  const storesFor = (category: string) => [...new Set(deals.filter((d) => d.category === category).map((d) => d.store))];
  const { items, hidden } = recommend(ai?.ideas ?? foodIdeas, (i) => textsOf(i).name, profile, health, ai ? null : craving, deals.flatMap((d) => d.category ?? []));
  const hiddenBy = [...new Set(hidden.flatMap((h) => [...h.allergens.map((a) => t(`allergens.${a}`)), ...h.diets.map((d) => t(`diets.${d}`))]))];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const typed = text.trim();
    if (typed.length < 2) return;
    setState("pending");
    setChange(null);
    const answer = await suggestIdeas(typed, profile).catch(() => ({ ok: false as const, reason: "failed" as const }));
    if (!answer.ok) return setState(answer.reason);
    setAi(fromAi(answer.items));
    setState("idle");
  };
  const pick = (value: Craving | null) => {
    setCraving(value);
    setAi(null);
    setChange(null);
    setState("idle");
  };

  const same = (name: string) => (e: FoodEntry) => normalizeText(e.label) === normalizeText(name);
  const rate = (name: string, kind: Rating) => {
    const before = { likes: profile.likes, dislikes: profile.dislikes };
    const label = name.slice(0, 60);
    const likes = profile.likes.filter((e) => !same(label)(e));
    const dislikes = profile.dislikes.filter((e) => !same(label)(e));
    const positive = kind === "like" || kind === "love";
    const was = positive
      ? profile.likes.some((e) => same(label)(e) && Boolean(e.love) === (kind === "love"))
      : profile.dislikes.some((e) => same(label)(e) && Boolean(e.never) === (kind === "never"));
    const entry: FoodEntry = { label, kind: "other", ingredient: null, ...(kind === "never" && { never: true }), ...(kind === "love" && { love: true }) };
    if (!was) (positive ? likes : dislikes).push(entry);
    void saveProfile({ likes: likes.slice(-100), dislikes: dislikes.slice(-100) });
    setChange({ kind: was ? "undone" : kind, name, before });
  };

  return (
    <div className="grid gap-8">
      <ChoiceGroup legend={t("shop.craving.legend")}>
        <Choice type="radio" name="craving" checked={!ai && craving === null} onChange={() => pick(null)}>{t("cravings.all")}</Choice>
        {cravingSchema.options.map((c) => (
          <Choice key={c} type="radio" name="craving" checked={!ai && craving === c} onChange={() => pick(c)}>{t(`cravings.${c}`)}</Choice>
        ))}
      </ChoiceGroup>

      <form onSubmit={submit} className="grid max-w-2xl gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="grid gap-1 text-lg font-semibold">
          {t("shop.craving.label")}
          <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder={t("shop.craving.placeholder")} className="h-13 text-lg font-normal" />
        </label>
        <Button type="submit" className="h-13 text-lg" disabled={state === "pending"}>{t(state === "pending" ? "shop.working" : "shop.craving.submit")}</Button>
        <div className="sm:col-span-2"><AiNotice kind="craving" /></div>
      </form>

      <div role="status" className="grid gap-3 empty:hidden">
        {state !== "idle" && state !== "pending" && <AiProblemMessage problem={state} kind="craving" />}
        {change && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-secondary px-4 py-3">
            <p>{t(`shop.change.${change.kind}`, { name: change.name })}</p>
            {change.kind !== "undone" && (
              <Button size="sm" variant="outline" onClick={() => { void saveProfile(change.before); setChange({ ...change, kind: "undone" }); }}>
                {t("common.undo")}
              </Button>
            )}
          </div>
        )}
      </div>

      {hidden.length > 0 && (
        <p className="flex items-start gap-2 font-semibold">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          {t("rec.hidden", { count: hidden.length, reasons: format.list(hiddenBy) })}
        </p>
      )}

      {items.length === 0 ? (
        <div className="grid justify-items-start gap-3">
          <h2>{t("rec.emptyTitle")}</h2>
          <p>{t("rec.empty")}</p>
          <Button variant="outline" onClick={() => pick(null)}>{t("rec.showAll")}</Button>
        </div>
      ) : (
        <section className="grid gap-3">
          <h2>{t(ai ? "shop.craving.aiResults" : "shop.craving.results")}</h2>
          <ul className="border-t-4 border-rail">
            {items.map((r) => {
              const texts = textsOf(r.idea);
              return (
                <Idea
                  key={`${r.idea.id}-${texts.name}`} item={r} texts={texts} dealStores={r.deal ? storesFor(r.idea.category) : []} onRate={(kind) => rate(texts.name, kind)}
                  liked={profile.likes.find(same(texts.name.slice(0, 60)))} disliked={profile.dislikes.some(same(texts.name.slice(0, 60)))}
                />
              );
            })}
          </ul>
        </section>
      )}
      <p><Link href="/seznam" className="font-semibold text-primary underline underline-offset-4">{t("shop.openList")}</Link></p>
    </div>
  );
}

function Idea({ item, texts, dealStores, liked, disliked, onRate }: {
  item: ReturnType<typeof recommend>["items"][number]; texts: Texts; dealStores: string[]; liked: FoodEntry | undefined; disliked: boolean;
  onRate: (kind: Rating) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const food = useFoodLabel();
  const { data: { items }, addItem } = useUserData();
  const [open, setOpen] = useState(false);
  const { idea } = item;
  const onList = items.some((i) => i.name === texts.name);
  const toggle = "h-11 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground";

  return (
    <li className="grid grid-cols-[4.5rem_1fr] gap-x-4 gap-y-4 border-b py-6 sm:grid-cols-[6rem_1fr] sm:gap-x-6">
      <Package pack={idea.pack} className="mx-auto h-24 w-auto self-start sm:h-28" />
      <div className="grid content-start gap-1.5">
        <h3 className="text-[1.75rem]">{texts.name}</h3>
        <p className="max-w-prose">{texts.description}</p>
        {(item.liked.length > 0 || item.tastes.length > 0) && (
          <p className="font-semibold text-positive">
            {item.liked.length > 0 && t("rec.liked", { list: format.list(item.liked.map(food.ingredient)) })}{" "}
            {item.tastes.length > 0 && t("rec.tastes", { list: format.list(item.tastes.map((x) => t(`tastes.${x}`).toLowerCase())) })}
          </p>
        )}
        {dealStores.length > 0 && <p className="font-semibold">{t("rec.deal", { stores: format.list(dealStores) })}</p>}
        {item.disliked.length > 0 && (
          <p className="font-semibold text-destructive">{t("rec.disliked", { list: format.list(item.disliked.map(food.ingredient)) })}</p>
        )}
        {item.allergensUnknown || item.dietUnknown ? (
          <p className="font-semibold text-destructive">{t("rec.unverified")}</p>
        ) : (
          <p className="text-muted-foreground">
            {idea.allergens?.length
              ? t("rec.contains", { list: format.list(idea.allergens.map((a) => t(`allergens.${a}`))) })
              : t("rec.noAllergens")}
          </p>
        )}
      </div>
      <div className="col-span-full flex flex-wrap gap-2 sm:col-start-2">
        <Button disabled={onList} onClick={() => addItem({ name: texts.name, category: idea.category, quantity: 1, store: null })}>
          {onList ? <Check aria-hidden /> : <Plus aria-hidden />}
          {t(onList ? "rec.added" : "rec.add")}
        </Button>
        <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>{t(open ? "shop.real.hide" : "shop.real.show")}</Button>
        <Button variant="outline" className={`${toggle} aria-pressed:[&_svg]:fill-current`} aria-pressed={Boolean(liked?.love)} onClick={() => onRate("love")}><Heart aria-hidden />{t("rec.love")}</Button>
        <Button variant="outline" className={toggle} aria-pressed={Boolean(liked && !liked.love)} onClick={() => onRate("like")}><ThumbsUp aria-hidden />{t("rec.like")}</Button>
        <Button variant="outline" className={toggle} aria-pressed={disliked} onClick={() => onRate("dislike")}><ThumbsDown aria-hidden />{t("rec.dislike")}</Button>
        <Button variant="ghost" onClick={() => onRate("never")}><Ban aria-hidden />{t("rec.never")}</Button>
      </div>
      {open && <div className="col-span-full sm:col-start-2"><RealProducts query={texts.search} category={idea.category} /></div>}
    </li>
  );
}
