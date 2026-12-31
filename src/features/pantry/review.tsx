"use client";

import { AlertTriangle, ChevronDown, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { ProductPhoto } from "@/features/products/product-photo";
import { MAX_PANTRY } from "@/lib/pantry";
import { pantryBook } from "@/lib/pantry-book";
import { fromDraft, PantryFields, type Draft } from "./fields";
import { usePantry, usePantryFormat } from "./use-pantry";

/** Kontrola toho, co přečetla AI nebo co je na účtence. Do spíže se nic neuloží, dokud to člověk nepotvrdí. */
export function PantryReview({ start, hint, onDone, onCancel }: { start: Draft[]; hint: string; onDone: () => void; onCancel: () => void }) {
  const t = useTranslations("pantry");
  const { today } = useUserData();
  const show = usePantryFormat();
  const stored = usePantry().length;
  const [drafts, setDrafts] = useState(start);
  /** Jedna věc se rozbalí rovnou, u víc věcí je napřed vidět přehled. */
  const [open, setOpen] = useState<string | null>(start.length === 1 ? start[0]!.id : null);
  const ready = drafts.map(fromDraft);
  const items = ready.filter((i) => i !== null);
  const full = stored + drafts.length > MAX_PANTRY;
  const undated = drafts.filter((d) => !d.expires).length;

  const save = async () => {
    await pantryBook.change(items, []);
    notice.show(t("saved", { count: items.length }));
    onDone();
  };
  return (
    <div className="grid max-w-3xl gap-5">
      <p className="flex items-start gap-3 rounded-md bg-secondary px-4 py-3 font-semibold"><AlertTriangle className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />{hint}</p>
      {undated > 0 && drafts.length > 1 && <p className="text-muted-foreground">{t("undated", { count: undated })}</p>}
      <ul className="grid gap-3">
        {drafts.map((d, i) => {
          const item = ready[i];
          const expanded = open === d.id;
          return (
            <li key={d.id} className="rounded-lg bg-card">
              <div className="flex items-center gap-1 pr-1">
                <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : d.id)} className="flex min-h-18 min-w-0 flex-1 items-center gap-3 rounded-lg py-2 pl-3 text-left hover:bg-accent">
                  <ProductPhoto src={d.image} name={d.name} category={d.category} className="size-12" />
                  <span className="min-w-0 flex-1 leading-snug">
                    <strong className="block font-semibold break-words">{d.name || t("noName")}</strong>
                    <span className="block text-sm text-muted-foreground">{item ? `${show.amount(item.amount, item.unit)}, ${show.expiry(item, today)}` : t("incomplete")}</span>
                  </span>
                  <ChevronDown className={expanded ? "size-5 shrink-0 rotate-180 text-primary" : "size-5 shrink-0 text-primary"} strokeWidth={2.5} aria-hidden />
                </button>
                <Button type="button" variant="ghost" size="icon" aria-label={t("drop", { name: d.name })} onClick={() => setDrafts(drafts.filter((x) => x.id !== d.id))}><X aria-hidden /></Button>
              </div>
              {/* Hledá se podle id: fotka data se může dočíst až po další úpravě. */}
              {expanded && <div className="px-4 pt-2 pb-5"><PantryFields draft={d} onChange={(next) => setDrafts((all) => all.map((x) => (x.id === next.id ? next : x)))} /></div>}
            </li>
          );
        })}
      </ul>
      {full && <p role="alert" className="font-semibold text-destructive">{t("full", { max: MAX_PANTRY })}</p>}
      <div className="flex flex-wrap gap-3">
        <Button className="h-14 text-lg font-bold" disabled={!items.length || items.length < drafts.length || full} onClick={save}>{t("save", { count: drafts.length })}</Button>
        <Button variant="ghost" className="h-14" onClick={onCancel}>{t("cancel")}</Button>
      </div>
    </div>
  );
}
