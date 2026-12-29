import { useTranslations } from "next-intl";
import { useUserData } from "@/components/user-data";
import { categoryFor } from "@/lib/art";
import { checkProduct, type Checkable } from "@/lib/product-check";

/** Zákazy z alergií a diet a věci z "nemám rád", přeložené pro zobrazení. */
export function useCheck() {
  const t = useTranslations();
  const { data } = useUserData();
  return (p: Checkable) => {
    const { allergens, diets, disliked, never } = checkProduct(p, data);
    return { banned: [...allergens.map((a) => t(`allergens.${a}`)), ...diets.map((d) => t(`diets.${d}`))], disliked, never };
  };
}
/** Nabídky obchodů složení neuvádějí, kontrolujeme aspoň název. */
export const offerCheckable = (name: string): Checkable => ({ name, ingredients: null, allergens: null, traces: [] });
/** Jen u potravin má smysl varovat, že složení neznáme. */
export const isFood = (name: string) => ![null, "household", "other"].includes(categoryFor(name));
