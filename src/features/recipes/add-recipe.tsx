"use client";

import { Camera, FileText, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { loadRecipe, type LinkProblem } from "@/app/nakoupit/actions";
import { readRecipePhoto, readRecipeText, type ReadProblem } from "@/app/recepty/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChoiceBody, choiceClass, FileButton } from "@/features/wallet/file-button";
import { typedLink } from "@/lib/find-link";
import { newId } from "@/lib/item-actions";
import { MAX_LINES, recipeBook, type SavedRecipe } from "@/lib/recipe-book";
import type { RawLine } from "@/lib/recipes";
import { shrinkImage } from "@/lib/shrink-image";
import { RecipeEditor } from "./recipe-editor";

type Way = "link" | "text";
type Problem = { from: "link"; reason: LinkProblem } | { from: "text" | "photo"; reason: ReadProblem | "unreadable" };

/** Nový recept z odkazu, fotky nebo textu. Před uložením ho člověk zkontroluje. */
export function AddRecipe({ onSaved, onCancel }: { onSaved: (id: string) => void; onCancel: () => void }) {
  const t = useTranslations("recipes");
  const r = useTranslations("recipe");
  const id = useId();
  const [way, setWay] = useState<Way | null>(null);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Way | "photo" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [draft, setDraft] = useState<SavedRecipe | null>(null);

  const prepare = (from: { name: string; servings: number | null; raw: RawLine[] } & Partial<SavedRecipe>) =>
    setDraft({
      id: newId(), scale: from.servings ? "persons" : "batches", url: null, note: null, ai: null, foreign: false, savedAt: new Date().toISOString(),
      ...from, raw: from.raw.slice(0, MAX_LINES),
    });
  const start = (from: Way | "photo") => {
    setProblem(null);
    setPending(from);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const typed = text.trim();
    // Odkaz vložený do textu je pořád odkaz.
    const link = typedLink(typed);
    if (link && !/\n/.test(typed)) {
      start("link");
      const answer = await loadRecipe(link).catch(() => ({ ok: false as const, reason: "unreachable" as const }));
      setPending(null);
      if (!answer.ok) return setProblem({ from: "link", reason: answer.reason });
      const { name, servings, raw, url, foreign, fromAi } = answer.recipe;
      return prepare({ name, servings, raw, url, foreign, ai: fromAi ? "page" : null });
    }
    if (way === "link") return setProblem({ from: "link", reason: "invalid" });
    start("text");
    const answer = await readRecipeText(typed).catch(() => ({ ok: false as const, reason: "failed" as const }));
    setPending(null);
    if (answer.ok) prepare(answer.recipe);
    else setProblem({ from: "text", reason: answer.reason });
  };
  const fromPhoto = async (file: File) => {
    start("photo");
    setWay(null);
    let image: string;
    try {
      image = await shrinkImage(file, 2000);
    } catch {
      setPending(null);
      return setProblem({ from: "photo", reason: "unreadable" });
    }
    const answer = await readRecipePhoto(image).catch(() => ({ ok: false as const, reason: "failed" as const }));
    setPending(null);
    if (answer.ok) prepare(answer.recipe);
    else setProblem({ from: "photo", reason: answer.reason });
  };

  if (draft) return <RecipeEditor start={draft} onCancel={() => setDraft(null)} onSave={(recipe) => { void recipeBook.save(recipe).then(() => onSaved(recipe.id)); }} />;
  const pick = (next: Way) => {
    setProblem(null);
    setWay(way === next ? null : next);
  };
  return (
    <div className="grid max-w-2xl gap-4">
      <div className="grid gap-3">
        <button type="button" aria-expanded={way === "link"} className={`${choiceClass} cursor-pointer`} onClick={() => pick("link")}><ChoiceBody icon={<Link2 />} title={t("way.link")} hint={t("way.linkHint")} /></button>
        <FileButton icon={<Camera />} title={t("way.photo")} hint={t("way.photoHint")} disabled={pending !== null} onFile={fromPhoto} />
        <button type="button" aria-expanded={way === "text"} className={`${choiceClass} cursor-pointer`} onClick={() => pick("text")}><ChoiceBody icon={<FileText />} title={t("way.text")} hint={t("way.textHint")} /></button>
      </div>
      {way && (
        <form onSubmit={submit} className="grid gap-3">
          <label htmlFor={id} className="font-semibold">{t(way === "link" ? "linkLabel" : "textLabel")}</label>
          {way === "link"
            ? <Input id={id} autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="https://" autoCapitalize="none" autoComplete="off" inputMode="url" />
            : <textarea id={id} autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={12_000} rows={10} placeholder={t("textExample")} className="w-full rounded-lg border border-input bg-card px-4 py-3" />}
          <Button type="submit" className="h-13 justify-self-start text-lg font-bold" disabled={pending !== null || text.trim().length < 4}>{t(pending ? "working" : "read")}</Button>
        </form>
      )}
      <div role="status" className="empty:hidden">
        {pending && <p className="text-lg font-semibold">{r(`pending.${pending === "text" ? "link" : pending}`)}</p>}
        {problem && (
          <div className="grid gap-1 rounded-md border-2 border-input bg-card px-4 py-3">
            <p className="font-semibold">{problem.from === "link" ? r(`linkProblem.${problem.reason}`) : t(`readProblem.${problem.reason}`)}</p>
            <p>{t(problem.from === "link" ? "nextLink" : "nextRead")}</p>
          </div>
        )}
      </div>
      <Button variant="ghost" className="justify-self-start" onClick={onCancel}>{t("back")}</Button>
      <p className="text-muted-foreground">{t("privacy")}</p>
    </div>
  );
}
