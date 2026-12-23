"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { useFoodLabel } from "@/components/use-food-label";
import { matchFood, type IngredientId } from "@/lib/foods";
import { normalizeText } from "@/lib/matching";
import type { FoodEntry } from "@/lib/schemas";

/** Otázka, na kterou musí uživatel odpovědět, než se položka uloží. Nic se neodvozuje potichu. */
type Question =
  | { ask: "which"; label: string; kind: FoodEntry["kind"]; options: readonly IngredientId[] }
  | { ask: "confirm"; label: string; id: IngredientId }
  | { ask: "ingredient"; label: string };

export function FoodEditor({ value, onChange, suggestions, label }: {
  value: FoodEntry[];
  onChange: (value: FoodEntry[]) => void;
  suggestions: readonly IngredientId[];
  label: string;
}) {
  const t = useTranslations("guide");
  const food = useFoodLabel();
  const [text, setText] = useState("");
  const [question, setQuestion] = useState<Question | null>(null);

  const has = (id: string) => value.some((v) => v.kind === "ingredient" && v.ingredient === id);
  const add = (...entries: FoodEntry[]) => {
    const key = (e: FoodEntry) => (e.kind === "ingredient" ? `id:${e.ingredient}` : `text:${normalizeText(e.label)}`);
    const known = new Set(value.map(key));
    onChange([...value, ...entries.filter((e) => !known.has(key(e)))].slice(0, 100));
    setQuestion(null);
    setText("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const typed = text.trim().slice(0, 60);
    if (!typed) return;
    const match = matchFood(typed);
    if (match.type === "ingredient") add({ label: typed, kind: "ingredient", ingredient: match.id });
    if (match.type === "dish") setQuestion({ ask: "confirm", label: typed, id: match.id });
    if (match.type === "ambiguous") setQuestion({ ask: "which", label: typed, kind: "ingredient", options: match.options });
    if (match.type === "unknown") setQuestion({ ask: "ingredient", label: typed });
  };

  return (
    <div className="grid gap-6">
      <ChoiceGroup legend={t("common")}>
        {suggestions.map((id) => (
          <Choice
            key={id}
            type="checkbox"
            checked={has(id)}
            onChange={() =>
              has(id)
                ? onChange(value.filter((v) => !(v.kind === "ingredient" && v.ingredient === id)))
                : add({ label: food.ingredient(id), kind: "ingredient", ingredient: id })
            }
          >
            {food.ingredient(id)}
          </Choice>
        ))}
      </ChoiceGroup>

      <form onSubmit={submit} className="flex items-end gap-2">
        <label className="grid min-w-0 flex-1 gap-1 font-semibold">
          {t("own")}
          <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={60} placeholder={t("ownPlaceholder")} className="font-normal" />
        </label>
        <Button type="submit" variant="outline">{t("add")}</Button>
      </form>

      <div aria-live="polite">
        {question && <QuestionBox key={question.ask + question.label} question={question} onAnswer={add} onAsk={setQuestion} />}
      </div>

      {value.length > 0 && (
        <div className="grid gap-2">
          <h2 className="text-2xl">{label}</h2>
          <ul className="flex flex-wrap gap-2">
            {value.map((entry, i) => (
              <li key={`${entry.label}-${i}`} className="flex max-w-full items-center rounded-full bg-secondary pl-4">
                <span className="min-w-0 break-words">{food.entry(entry)}</span>
                <Button
                  variant="ghost" size="icon" className="rounded-full"
                  aria-label={t("removeFood", { name: food.entry(entry) })}
                  onClick={() => onChange(value.filter((_, j) => j !== i))}
                ><X aria-hidden /></Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function QuestionBox({ question: q, onAnswer, onAsk }: {
  question: Question;
  onAnswer: (...entries: FoodEntry[]) => void;
  onAsk: (question: Question | null) => void;
}) {
  const t = useTranslations("guide");
  const food = useFoodLabel();
  const [answer, setAnswer] = useState("");
  const box = "grid justify-items-start gap-4 rounded-md border-2 border-primary bg-card p-5";

  if (q.ask === "which") {
    const entry = (id: IngredientId): FoodEntry => ({ label: q.kind === "ingredient" ? food.ingredient(id) : q.label, kind: q.kind, ingredient: id });
    return (
      <div className={box}>
        <p className="font-semibold">{t("which", { name: q.label })}</p>
        <div className="flex flex-wrap gap-2">
          {q.options.map((id) => <Button key={id} variant="outline" onClick={() => onAnswer(entry(id))}>{food.ingredient(id)}</Button>)}
          {q.kind === "ingredient" && (
            <Button variant="outline" onClick={() => onAnswer(...q.options.map(entry))}>{t("both")}</Button>
          )}
          <Button variant="ghost" onClick={() => onAsk(null)}>{t("cancel")}</Button>
        </div>
      </div>
    );
  }
  if (q.ask === "confirm") {
    return (
      <div className={box}>
        <p className="font-semibold">{t("confirm", { name: q.label, ingredient: food.ingredient(q.id) })}</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onAnswer({ label: q.label, kind: "dish", ingredient: q.id })}>{t("confirmYes", { ingredient: food.ingredient(q.id) })}</Button>
          <Button variant="outline" onClick={() => onAnswer({ label: q.label, kind: "dish", ingredient: null })}>{t("confirmNo")}</Button>
          <Button variant="ghost" onClick={() => onAsk(null)}>{t("cancel")}</Button>
        </div>
      </div>
    );
  }
  const save = (event: FormEvent) => {
    event.preventDefault();
    const typed = answer.trim();
    const match = matchFood(typed);
    if (match.type === "ambiguous") return onAsk({ ask: "which", label: q.label, kind: "other", options: match.options });
    onAnswer({ label: q.label, kind: "other", ingredient: match.type === "unknown" ? typed || null : match.id });
  };
  return (
    <form onSubmit={save} className={box}>
      <label className="grid w-full gap-1 font-semibold">
        {t("mainIngredient", { name: q.label })}
        <Input value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={60} className="font-normal" />
        <span className="font-normal text-muted-foreground">{t("mainIngredientHint")}</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{t(answer.trim() ? "saveFood" : "saveWithout")}</Button>
        <Button type="button" variant="ghost" onClick={() => onAsk(null)}>{t("cancel")}</Button>
      </div>
    </form>
  );
}
