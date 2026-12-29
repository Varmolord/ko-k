import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

/** Počet kusů. Tlačítka jsou dost velká na palec. */
export function Stepper({ name, value, onChange }: { name: string; value: number; onChange: (value: number) => void }) {
  const t = useTranslations("list");
  const step = "grid size-11 place-items-center rounded-full disabled:opacity-40 hover:bg-card";
  return (
    <span className="flex shrink-0 items-center rounded-full bg-secondary">
      <button type="button" className={step} aria-label={t("less", { name })} disabled={value <= 1} onClick={() => onChange(value - 1)}><Minus className="size-4.5" aria-hidden /></button>
      <span className="min-w-7 text-center font-semibold tabular-nums">{t("quantity", { count: value })}</span>
      <button type="button" className={step} aria-label={t("more", { name })} disabled={value >= 99} onClick={() => onChange(value + 1)}><Plus className="size-4.5" aria-hidden /></button>
    </span>
  );
}
