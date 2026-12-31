"use client";

import { Camera } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { readExpiry, type PantryProblem } from "@/app/spiz/actions";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { categoryFor } from "@/lib/art";
import { newId } from "@/lib/item-actions";
import { editUnits, places, readAmount, type EditUnit, type FoundFood, type PantryItem } from "@/lib/pantry";
import { shrinkImage } from "@/lib/shrink-image";
import { cn } from "@/lib/utils";

/** Rozepsaná věc: množství je text, dokud ho člověk nedopíše. */
export type Draft = Omit<PantryItem, "amount" | "unit"> & { amount: string; unit: EditUnit };

export function toDraft(food: FoundFood & Partial<Pick<PantryItem, "id" | "addedAt">>): Draft {
  const big = food.unit !== "pcs" && food.amount !== null && food.amount >= 1000;
  return {
    ...food, id: food.id ?? newId(), addedAt: food.addedAt ?? new Date().toISOString(),
    amount: food.amount === null ? "" : String(big ? food.amount / 1000 : food.amount).replace(".", ","), unit: big ? (food.unit === "g" ? "kg" : "l") : food.unit,
  };
}
/** null = něco ještě chybí nebo nejde přečíst. */
export function fromDraft(draft: Draft): PantryItem | null {
  const amount = readAmount(draft.amount, draft.unit);
  const name = draft.name.trim();
  if (!amount || !name || (draft.expires !== null && !/^20\d\d-\d\d-\d\d$/.test(draft.expires))) return null;
  return { ...draft, ...amount, name };
}

const field = "grid content-start gap-1 text-[0.9375rem] font-semibold";

/** Políčka jedné potraviny. Stejná při kontrole fotky i při pozdější úpravě. */
export function PantryFields({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  const t = useTranslations("pantry");
  const id = useId();
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<PantryProblem | "unreadable" | null>(null);
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const badAmount = readAmount(draft.amount, draft.unit) === undefined;

  const photo = async (file: File) => {
    setProblem(null);
    setReading(true);
    const image = await shrinkImage(file, 1600).catch(() => null);
    const answer = image === null ? { ok: false as const, reason: "unreadable" as const } : await readExpiry(image).catch(() => ({ ok: false as const, reason: "failed" as const }));
    setReading(false);
    if (answer.ok) set({ expires: answer.expires, dateKind: answer.dateKind ?? draft.dateKind });
    else setProblem(answer.reason);
  };

  return (
    <div className="grid gap-4">
      <label className={field}>{t("name")}<Input value={draft.name} onChange={(e) => set({ name: e.target.value, category: categoryFor(e.target.value) ?? draft.category })} maxLength={80} autoComplete="off" className="font-normal" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className={field}>{t("amount")}<Input value={draft.amount} onChange={(e) => set({ amount: e.target.value })} inputMode="decimal" maxLength={9} autoComplete="off" aria-invalid={badAmount} aria-describedby={`${id}-a`} className="font-normal" /></label>
        <label className={field}>{t("unitLabel")}<NativeSelect value={draft.unit} onChange={(e) => set({ unit: editUnits.find((u) => u === e.target.value) ?? draft.unit })} className="font-normal">{editUnits.map((u) => <option key={u} value={u}>{t(`units.${u}`)}</option>)}</NativeSelect></label>
      </div>
      <p id={`${id}-a`} role="alert" className="-mt-2 font-semibold text-destructive empty:hidden">{badAmount && t("badAmount")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={field}>{t("expires")}<Input type="date" value={draft.expires ?? ""} min="2020-01-01" max="2099-12-31" onChange={(e) => set({ expires: e.target.value || null })} className="font-normal" /></label>
        <label className={field}>
          {t("dateKind")}
          <NativeSelect value={draft.dateKind ?? ""} disabled={!draft.expires} onChange={(e) => set({ dateKind: e.target.value === "use" || e.target.value === "best" ? e.target.value : null })} className="font-normal disabled:opacity-60">
            <option value="">{t("kinds.unknown")}</option><option value="use">{t("kinds.use")}</option><option value="best">{t("kinds.best")}</option>
          </NativeSelect>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-input px-4 font-semibold text-primary focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ring hover:bg-accent has-disabled:opacity-60">
          <input type="file" accept="image/*" capture="environment" disabled={reading} className="absolute inset-0 size-full cursor-pointer opacity-0" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void photo(file); }} />
          <Camera className="size-5" aria-hidden />{t(reading ? "readingDate" : "photoDate")}
        </label>
        <p role="status" className="font-semibold empty:hidden">{problem && t(problem === "nothing" ? "dateNotFound" : `problem.${problem}`)}</p>
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-1 text-[0.9375rem] font-semibold">{t("place")}</legend>
        <div className="grid grid-cols-3 gap-2">
          {places.map((p) => (
            <label key={p} className={cn("relative grid min-h-11 cursor-pointer place-items-center rounded-full border-2 px-2 text-center font-semibold focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ring", draft.place === p ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
              <input type="radio" name={`${id}-misto`} checked={draft.place === p} onChange={() => set({ place: p })} className="absolute inset-0 size-full cursor-pointer opacity-0" />{t(`places.${p}`)}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
