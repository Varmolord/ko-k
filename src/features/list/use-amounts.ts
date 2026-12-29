import { useFormatter, useTranslations } from "next-intl";
import type { ItemUse, ListItem } from "@/lib/schemas";
import { totals } from "@/lib/shopping-list";

/** Množství u položky: součet surovin z jídel, jinak počet kusů. */
export function useAmounts() {
  const unit = useTranslations("shop.unit");
  const format = useFormatter();
  const amount = (u: Pick<ItemUse, "amount" | "unit">) => unit(u.unit, { amount: format.number(u.amount, { maximumFractionDigits: 2 }) });
  const total = (uses: ItemUse[]) => totals(uses).map(amount).join(" + ");
  const itemTotal = (item: Pick<ListItem, "uses" | "quantity">) => (item.uses.length ? total(item.uses) : unit("pcs", { amount: item.quantity }));
  return { amount, total, itemTotal };
}
