import { useTranslations } from "next-intl";
import { useId } from "react";
import { Input } from "@/components/ui/input";
import { parsePrice } from "@/lib/basket";

/** Částka v Kč. Čárka i tečka, prázdné pole znamená neuvedeno. */
export function PriceInput({ label, hint, value, max, onChange }: { label: string; hint?: string; value: string; max?: number; onChange: (value: string) => void }) {
  const t = useTranslations("price");
  const id = useId();
  const wrong = parsePrice(value, max) === undefined;
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <div className="relative">
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" maxLength={12} autoComplete="off" aria-invalid={wrong} aria-describedby={`${id}-hint`} className="pr-14" />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-muted-foreground">Kč</span>
      </div>
      <p id={`${id}-hint`} role={wrong ? "alert" : undefined} className={wrong ? "font-semibold text-destructive" : "text-[0.9375rem] text-muted-foreground empty:hidden"}>{wrong ? t("wrong") : hint}</p>
    </div>
  );
}
