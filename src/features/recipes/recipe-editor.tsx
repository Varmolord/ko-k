"use client";

import { Sparkles, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { recipeToRaw } from "@/lib/ingredient-lines";
import { MAX_LINES, NOTE_MAX, rescale, type SavedRecipe } from "@/lib/recipe-book";

/** Kontrola a úprava receptu před uložením: název, porce, suroviny a poznámka. */
export function RecipeEditor({ start, onSave, onCancel }: { start: SavedRecipe; onSave: (recipe: SavedRecipe) => void; onCancel: () => void }) {
  const t = useTranslations("recipes");
  const all = useTranslations();
  const format = useFormatter();
  const [name, setName] = useState(start.name);
  const [servings, setServings] = useState(start.servings === null ? "" : String(start.servings));
  const [raw, setRaw] = useState(start.raw);
  const [line, setLine] = useState("");
  const [note, setNote] = useState(start.note ?? "");
  const [problem, setProblem] = useState<"name" | "servings" | "lines" | null>(null);
  const count = /^\d{1,3}$/.test(servings.trim()) && Number(servings) >= 1 && Number(servings) <= 100 ? Number(servings) : null;
  const base = start.servings ?? 1;

  const addLine = () => {
    // Množství zapisuje člověk pro celý recept, uvnitř je na tolik porcí, na kolik recept přišel.
    const added = recipeToRaw([line], base);
    if (!added.length) return;
    setRaw([...raw, ...added].slice(0, MAX_LINES));
    setLine("");
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setProblem("name");
    if (servings.trim() && count === null) return setProblem("servings");
    if (!raw.length) return setProblem("lines");
    // Jídlo z nabídky je už na osobu, i když počet porcí neuvádí.
    const perPerson = start.scale === "persons" && start.servings === null;
    onSave({
      ...start, name: name.trim(), note: note.trim() || null, servings: count, raw: perPerson ? raw : rescale(raw, start.servings, count),
      scale: perPerson || count !== null ? "persons" : "batches",
    });
  };
  const label = "grid gap-1 font-semibold";
  return (
    <form onSubmit={save} noValidate className="grid max-w-2xl gap-5">
      {start.ai && <p className="flex items-start gap-3 rounded-md bg-secondary px-4 py-3 font-semibold"><Sparkles className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />{t("checkAi")}</p>}
      <label className={label}>{t("name")}<Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="font-normal" /></label>
      <label className={label}>
        {t("servings")}
        <Input value={servings} onChange={(e) => setServings(e.target.value)} inputMode="numeric" maxLength={3} className="max-w-32 font-normal" />
        <span className="font-normal text-muted-foreground">{t("servingsHint")}</span>
      </label>
      <section className="grid gap-2">
        <h2 className="text-lg">{t("lines")}</h2>
        <ul className="rounded-lg bg-card py-1">
          {raw.map((l, i) => (
            <li key={`${l.name} ${i}`} className="flex min-h-13 items-center gap-3 py-1 pr-1 pl-3">
              <Tile name={l.name} category={l.category} className="size-10 rounded-sm" />
              <span className="min-w-0 flex-1 leading-snug break-words"><strong className="font-semibold">{l.name}</strong>{l.perPerson !== null && <span className="text-muted-foreground">, {all(`shop.unit.${l.unit}`, { amount: format.number(l.perPerson * base, { maximumFractionDigits: 1 }) })}</span>}{l.perPerson === null && l.note && <span className="text-muted-foreground">, {l.note}</span>}</span>
              <Button type="button" variant="ghost" size="icon" aria-label={t("removeLine", { name: l.name })} onClick={() => setRaw(raw.filter((_, n) => n !== i))}><X aria-hidden /></Button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <Input
            value={line} onChange={(e) => setLine(e.target.value)} maxLength={200} aria-label={t("addLine")} placeholder={t("lineExample")} autoComplete="off"
            onKeyDown={(e) => { if (e.key !== "Enter") return; e.preventDefault(); addLine(); }}
          />
          <Button type="button" variant="outline" className="h-auto shrink-0" disabled={line.trim().length < 2 || raw.length >= MAX_LINES} onClick={addLine}>{t("addLineButton")}</Button>
        </div>
      </section>
      <label className={label}>
        {t("note")}
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} rows={note.length > 200 ? 10 : 4} placeholder={t("noteExample")} className="w-full rounded-lg border border-input bg-card px-4 py-3 font-normal" />
      </label>
      <p role="alert" className="font-semibold text-destructive empty:hidden">{problem && t(`problem.${problem}`)}</p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" className="h-13 text-lg font-bold">{t("save")}</Button>
        <Button type="button" variant="ghost" className="h-13" onClick={onCancel}>{t("cancel")}</Button>
      </div>
    </form>
  );
}
