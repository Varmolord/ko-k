"use client";

import { Heart, ThumbsDown, ThumbsUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { useFoodLabel } from "@/components/use-food-label";
import { matchFood, type IngredientId } from "@/lib/foods";
import { findRecipe, recipeIds, recipeIngredients } from "@/lib/recipes";
import type { FoodEntry, Profile } from "@/lib/schemas";
import { normalizeText } from "@/lib/text";
import { cn } from "@/lib/utils";

type Lists = Pick<Profile, "likes" | "dislikes">;
type Opinion = "love" | "like" | "dislike";

const opinions = [
  { id: "love", Icon: Heart, column: "loveColumn", label: "loveItem", pressed: "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:[&_svg]:fill-current" },
  { id: "like", Icon: ThumbsUp, column: "likeColumn", label: "likeItem", pressed: "aria-pressed:border-positive aria-pressed:bg-positive aria-pressed:text-background" },
  { id: "dislike", Icon: ThumbsDown, column: "dislikeColumn", label: "dislikeItem", pressed: "aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background" },
] as const;

const commonIngredients: IngredientId[] = [
  "onion", "garlic", "mushroom", "tomato", "bellPepper", "dill", "fish", "chicken", "pork", "beef", "hardCheese", "olive", "spinach", "coriander",
];

const keyOf = (e: FoodEntry) => (e.kind === "ingredient" && e.ingredient ? `id:${normalizeText(e.ingredient)}` : `text:${normalizeText(e.label)}`);
const without = (list: FoodEntry[], entry: FoodEntry) => list.filter((e) => keyOf(e) !== keyOf(entry));

/** Seznam, kde u každé položky stačí ťuknout na srdce, palec nahoru nebo dolů. */
export function PreferenceEditor({ kind, value, onChange }: {
  kind: "ingredient" | "dish";
  value: Lists;
  onChange: (value: Lists) => void;
}) {
  const t = useTranslations("guide");
  const dishes = useTranslations("dishes");
  const food = useFoodLabel();
  const [text, setText] = useState("");
  /** Právě připsané položky, které ještě čekají na hodnocení. */
  const [fresh, setFresh] = useState<FoodEntry[]>([]);
  const [choose, setChoose] = useState<{ label: string; options: readonly IngredientId[] } | null>(null);
  const [why, setWhy] = useState<FoodEntry | null>(null);

  const ingredient = (id: IngredientId): FoodEntry => ({ label: food.ingredient(id), kind: "ingredient", ingredient: id });
  const common: FoodEntry[] =
    kind === "ingredient"
      ? commonIngredients.map(ingredient)
      : recipeIds.map((id) => ({ label: dishes(id), kind: "dish", ingredient: null }));
  const mine = [...value.likes, ...value.dislikes].filter((e) => (e.kind === "ingredient") === (kind === "ingredient"));
  const rows = [...new Map([...fresh, ...mine, ...common].map((e) => [keyOf(e), e])).values()];
  // Pořadí drží: vlastní položky nahoře, časté v pevném pořadí, aby řádek po ťuknutí neuskočil.
  const commonKeys = new Set(common.map(keyOf));
  const sorted = [...rows.filter((e) => !commonKeys.has(keyOf(e))), ...common];

  const half = Math.ceil(sorted.length / 2);

  const opinionOn = (entry: FoodEntry): Opinion | null => {
    const liked = value.likes.find((e) => keyOf(e) === keyOf(entry));
    if (liked) return liked.love ? "love" : "like";
    return value.dislikes.some((e) => keyOf(e) === keyOf(entry)) ? "dislike" : null;
  };
  const rate = (entry: FoodEntry, opinion: Opinion) => {
    const on = opinionOn(entry) === opinion;
    const { label, kind: entryKind, ingredient: main } = entry;
    const rated: FoodEntry = { label, kind: entryKind, ingredient: main, ...(opinion === "love" && { love: true }) };
    const list = opinion === "dislike" ? "dislikes" : "likes";
    const next: Lists = { likes: without(value.likes, entry), dislikes: without(value.dislikes, entry) };
    if (!on) next[list] = [...next[list], rated].slice(-100);
    else if (!commonKeys.has(keyOf(entry)) && !fresh.some((e) => keyOf(e) === keyOf(entry))) setFresh([entry, ...fresh]);
    onChange(next);
    setWhy(!on && opinion === "dislike" && entry.kind !== "ingredient" ? entry : null);
  };
  const add = (...entries: FoodEntry[]) => {
    setFresh([...entries.filter((e) => !rows.some((r) => keyOf(r) === keyOf(e))), ...fresh]);
    setChoose(null);
    setText("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const typed = text.trim().slice(0, 60);
    if (!typed) return;
    if (kind === "dish") return add({ label: typed, kind: "dish", ingredient: null });
    const match = matchFood(typed);
    if (match.type === "ambiguous") return setChoose({ label: typed, options: match.options });
    if (match.type === "ingredient") return add(ingredient(match.id));
    if (match.type === "dish" || findRecipe(typed)) return add({ label: typed, kind: "dish", ingredient: null });
    add({ label: typed, kind: "ingredient", ingredient: typed });
  };

  return (
    <div className="grid gap-6">
      <form onSubmit={submit} className="flex max-w-xl items-end gap-2">
        <label className="grid min-w-0 flex-1 gap-1 font-semibold">
          {t(kind === "dish" ? "ownDish" : "own")}
          <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={60} placeholder={t(kind === "dish" ? "ownDishPlaceholder" : "ownPlaceholder")} className="font-normal" />
        </label>
        <Button type="submit" variant="outline">{t("add")}</Button>
      </form>

      <div aria-live="polite" className="empty:hidden">
        {choose && (
          <div className="grid max-w-xl justify-items-start gap-4 rounded-md border-2 border-primary bg-card p-5">
            <p className="font-semibold">{t("which", { name: choose.label })}</p>
            <div className="flex flex-wrap gap-2">
              {choose.options.map((id) => <Button key={id} variant="outline" onClick={() => add(ingredient(id))}>{food.ingredient(id)}</Button>)}
              <Button variant="outline" onClick={() => add(...choose.options.map(ingredient))}>{t("both")}</Button>
              <Button variant="ghost" onClick={() => setChoose(null)}>{t("cancel")}</Button>
            </div>
          </div>
        )}
      </div>

      {/* Na šířku dva sloupce, každý se záhlavím nad svými palci. */}
      <div className="grid items-start gap-3 xl:grid-cols-2">
        {[sorted.slice(0, half), sorted.slice(half)].map((part, column) => (
          <div key={column} className="rounded-xl bg-card px-4 pt-4 pb-1 sm:px-5">
            <div aria-hidden className="flex items-end justify-end gap-2 border-b-2 max-[24rem]:gap-1 pb-2 text-sm font-semibold">
              {opinions.map((o) => <span key={o.id} className="w-14 text-center leading-tight max-[24rem]:w-12 max-[24rem]:text-xs sm:w-16">{t(o.column)}</span>)}
            </div>
            <ul>
              {part.map((entry) => {
                const name = food.entry(entry);
                const current = opinionOn(entry);
                const isFresh = current === null && fresh.some((e) => keyOf(e) === keyOf(entry));
                return (
                  <li key={keyOf(entry)} className={cn("border-b last:border-b-0", isFresh && "-mx-2 rounded-sm bg-secondary px-2")}>
                    <div className="flex items-center gap-2 py-1.5 max-[24rem]:gap-1">
                      <span className="min-w-0 flex-1 text-lg break-words first-letter:uppercase">{name}</span>
                      {opinions.map(({ id, Icon, label, pressed }) => (
                        <Button
                          key={id} type="button" variant="outline" aria-pressed={current === id} aria-label={t(label, { name })}
                          onClick={() => rate(entry, id)}
                          className={cn("w-14 px-0 max-[24rem]:w-12 sm:w-16", pressed)}
                        >
                          <Icon aria-hidden />
                        </Button>
                      ))}
                    </div>
                    {why && keyOf(why) === keyOf(entry) && (
                      <Why
                        dish={entry}
                        onDone={(entries) => {
                          let next = value;
                          for (const e of entries) next = { likes: without(next.likes, e), dislikes: [...without(next.dislikes, e), e].slice(-100) };
                          if (entries.length) onChange(next);
                          setWhy(null);
                        }}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Co na jídle vadí. Surovinu uživatel vybírá sám, aplikace ji jen nabídne. */
function Why({ dish, onDone }: { dish: FoodEntry; onDone: (entries: FoodEntry[]) => void }) {
  const t = useTranslations("guide");
  const food = useFoodLabel();
  const [picked, setPicked] = useState<IngredientId[]>([]);
  const [own, setOwn] = useState("");
  const recipe = findRecipe(dish.label);
  const match = matchFood(dish.label);
  const options = recipe ? recipeIngredients(recipe) : match.type === "dish" ? [match.id] : [];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const entries = picked.map((id): FoodEntry => ({ label: food.ingredient(id), kind: "ingredient", ingredient: id }));
    const typed = own.trim();
    if (typed) {
      const found = matchFood(typed);
      const ids = found.type === "ingredient" ? [found.id] : found.type === "ambiguous" ? found.options : [];
      if (ids.length) entries.push(...ids.map((id): FoodEntry => ({ label: food.ingredient(id), kind: "ingredient", ingredient: id })));
      else entries.push({ label: typed, kind: "ingredient", ingredient: typed });
    }
    onDone(entries);
  };
  return (
    <form onSubmit={submit} className="mb-3 grid gap-4 rounded-md border-2 border-primary p-4">
      <ChoiceGroup legend={t("why", { name: food.entry(dish) })} hint={t("whyHint")}>
        {options.map((id) => (
          <Choice key={id} type="checkbox" checked={picked.includes(id)} onChange={() => setPicked(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id])}>
            {food.ingredient(id)}
          </Choice>
        ))}
      </ChoiceGroup>
      {options.length === 0 && (
        <label className="grid gap-1 font-semibold">
          {t("whyOwn")}
          <Input value={own} onChange={(e) => setOwn(e.target.value)} maxLength={60} className="font-normal" />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={picked.length === 0 && !own.trim()}>{t("whySave")}</Button>
        <Button type="button" variant="outline" onClick={() => onDone([])}>{t("whyNothing")}</Button>
      </div>
    </form>
  );
}
