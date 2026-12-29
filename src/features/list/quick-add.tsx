"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRef, useState, type ClipboardEvent, type FormEvent, type ReactNode } from "react";
import { Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useUserData } from "@/components/user-data";
import { healthConflicts } from "@/lib/frequent";
import { guessCategory, parseItems, type ParsedItem } from "@/lib/parse-items";
import { categorySchema, type Category } from "@/lib/schemas";
import type { NewItem } from "@/lib/shopping-list";
import { cn } from "@/lib/utils";
import { Stepper } from "./stepper";

const MAX_TEXT = 8000;

/** Pole na rychlý zápis. Víc věcí najednou nejdřív ukáže ke schválení. */
export function QuickAdd({ label, placeholder, store = null, askCategory = false, autoFocus, className, onAdd, children }: {
  label: string; placeholder: string; store?: string | null;
  /** Zeptat se na oddělení, když ho z názvu nepoznáme. */
  askCategory?: boolean; autoFocus?: boolean; className?: string; onAdd: (items: NewItem[]) => void;
  /** Co nabídnout pod polem k právě napsané věci. */
  children?: (text: string, clear: () => void) => ReactNode;
}) {
  const t = useTranslations();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Category>("other");
  const [review, setReview] = useState<ParsedItem[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const parsed = parseItems(text);
  const single = parsed.length === 1 ? parsed[0]! : null;
  const unknown = askCategory && single !== null && single.name.length > 2 && !guessCategory(single.name);

  const add = (items: ParsedItem[], fallback: Category = "other") => {
    onAdd(items.map((i) => ({ ...i, category: guessCategory(i.name) ?? fallback, store })));
    setText("");
    setPicked("other");
    setReview(null);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Klávesnice zůstane nahoře, další věc se píše hned.
    input.current?.focus();
    if (parsed.length > 1) setReview(parsed);
    else if (single) add([single], picked);
  };
  /** Pole řádky z vloženého textu zahodí a věci by se slepily. Víc řádků proto bereme rovnou ze schránky. */
  const paste = (event: ClipboardEvent) => {
    const clip = event.clipboardData.getData("text/plain").trim().slice(0, MAX_TEXT);
    if (!/[\n\r]/.test(clip)) return;
    const items = parseItems(`${text}\n${clip}`);
    if (items.length < 2) return;
    event.preventDefault();
    setReview(items);
  };

  return (
    <>
      <form onSubmit={submit} className={cn("grid gap-2.5", className)}>
        <div className="relative">
          <Input ref={input} value={text} onChange={(e) => setText(e.target.value)} onPaste={paste} aria-label={label} placeholder={placeholder} maxLength={1000} required autoComplete="off" autoFocus={autoFocus} enterKeyHint="done" className="h-14 pr-32" />
          <Button type="submit" className="absolute top-1.5 right-1.5 h-11">{t("list.add")}</Button>
        </div>
        {unknown && (
          <label className="flex items-center gap-3 pl-2 font-semibold">
            {t("list.category")}
            <span className="flex-1"><CategorySelect value={picked} onChange={setPicked} /></span>
          </label>
        )}
      </form>
      {children?.(single?.name ?? "", () => setText(""))}
      {review && <Review items={review} onAdd={add} onClose={() => setReview(null)} />}
    </>
  );
}

export function CategorySelect({ value, onChange }: { value: Category; onChange: (category: Category) => void }) {
  const t = useTranslations("categories");
  return (
    <NativeSelect value={value} onChange={(e) => onChange(categorySchema.parse(e.target.value))} className="font-normal">
      {categorySchema.options.map((c) => <option key={c} value={c}>{t(c)}</option>)}
    </NativeSelect>
  );
}

/** Co jsme ve vloženém textu poznali. Věc proti alergii nebo dietě je předem odškrtnutá, ale smí se vybrat pro někoho jiného. */
function Review({ items, onAdd, onClose }: { items: ParsedItem[]; onAdd: (items: ParsedItem[]) => void; onClose: () => void }) {
  const t = useTranslations();
  const format = useFormatter();
  const { data: { health } } = useUserData();
  const [rows, setRows] = useState(() => items.map((item) => {
    const { allergens, diets } = healthConflicts(item.name, health);
    const conflicts = [...allergens.map((a) => t(`allergens.${a}`)), ...diets.map((d) => t(`diets.${d}`))];
    return { ...item, conflicts, on: conflicts.length === 0 };
  }));
  const chosen = rows.filter((r) => r.on);
  const change = (index: number, patch: { on?: boolean; quantity?: number }) => setRows(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("comfort.close")} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold">{t("comfort.review.title")}</DialogTitle>
          <DialogDescription className="text-base">{t("comfort.review.hint")}</DialogDescription>
        </DialogHeader>
        <ul className="-mx-2 max-h-[55dvh] overflow-y-auto">
          {rows.map((r, i) => (
            <li key={i} className="flex min-h-15 flex-wrap items-center gap-x-2 px-2 py-1.5">
              <label className="flex min-h-12 min-w-0 flex-1 basis-48 cursor-pointer items-center gap-3">
                <input type="checkbox" className="tick tick-square" checked={r.on} onChange={(e) => change(i, { on: e.target.checked })} />
                <Tile name={r.name} category={guessCategory(r.name) ?? undefined} className="size-10 rounded-sm" />
                <span className="min-w-0">
                  <span className={cn("block leading-snug font-semibold break-words", !r.on && "text-muted-foreground")}>{r.name}</span>
                  {r.conflicts.length > 0 && <span className="block text-[0.9375rem] leading-snug font-semibold text-destructive">{t("comfort.review.conflict", { list: format.list(r.conflicts) })}</span>}
                </span>
              </label>
              {r.on && <span className="ml-auto"><Stepper name={r.name} value={r.quantity} onChange={(quantity) => change(i, { quantity })} /></span>}
            </li>
          ))}
        </ul>
        <Button className="h-14 text-lg font-bold" disabled={chosen.length === 0} onClick={() => onAdd(chosen.map(({ name, quantity }) => ({ name, quantity })))}>
          {t("add.addCount", { count: chosen.length })}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
