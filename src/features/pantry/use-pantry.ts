import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useSyncExternalStore } from "react";
import { byExpiry, freshness, type PantryItem } from "@/lib/pantry";
import { daysBetween } from "@/lib/dates";
import { pantryBook } from "@/lib/pantry-book";

export function usePantry() {
  const items = useSyncExternalStore(pantryBook.subscribe, pantryBook.get, pantryBook.getServer);
  return useMemo(() => [...items].sort(byExpiry), [items]);
}

/** Množství a datum tak, jak je vidí člověk. */
export function usePantryFormat() {
  const t = useTranslations();
  const format = useFormatter();
  const amount = (value: number | null, unit: PantryItem["unit"]) => {
    if (value === null) return t("pantry.noAmount");
    const big = unit !== "pcs" && value >= 1000;
    return t(`pantry.unit.${big ? (unit === "g" ? "kg" : "l") : unit}`, { amount: format.number(big ? value / 1000 : value, { maximumFractionDigits: 2 }) });
  };
  const expiry = (item: PantryItem, today: string) => {
    if (!item.expires) return t("pantry.noDate");
    const left = daysBetween(today, item.expires);
    const date = format.dateTime(new Date(`${item.expires}T12:00:00Z`), { day: "numeric", month: "numeric", year: "numeric" });
    if (freshness(item, today) === "past") return t(item.dateKind === "best" ? "pantry.pastBest" : "pantry.pastUse", { date });
    return left <= 7 ? t("pantry.inDays", { count: left, date }) : t("pantry.until", { date });
  };
  /** "dnes", "zítra", "do 3. 1." Prošlou trvanlivost bereme jako dnešek. */
  const deadline = (item: PantryItem, today: string) => {
    const left = item.expires ? daysBetween(today, item.expires) : 0;
    return left <= 0 ? t("pantry.today") : left === 1 ? t("pantry.tomorrow") : t("pantry.byDate", { date: format.dateTime(new Date(`${item.expires}T12:00:00Z`), { day: "numeric", month: "numeric" }) });
  };
  return { amount, expiry, deadline };
}
