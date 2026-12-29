import { CheckCheck, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import type { useListSteps } from "@/components/use-list-steps";
import type { ListItem } from "@/lib/schemas";

/** Odškrtne celý seznam, nebo ho vrátí. */
export function TickAll({ items, steps }: { items: ListItem[]; steps: ReturnType<typeof useListSteps> }) {
  const t = useTranslations("list");
  const all = items.every((i) => i.done);
  return (
    <button type="button" onClick={() => steps.tickAll(items, !all)} className="inline-flex min-h-11 items-center gap-2 text-[0.9375rem] font-semibold text-primary underline underline-offset-4">
      {all ? <RotateCcw className="size-4.5" aria-hidden /> : <CheckCheck className="size-4.5" aria-hidden />}{t(all ? "untickAll" : "tickAll")}
    </button>
  );
}
