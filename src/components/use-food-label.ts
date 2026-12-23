import { useTranslations } from "next-intl";
import { isIngredientId } from "@/lib/foods";
import type { FoodEntry } from "@/lib/schemas";

/** Názvy surovin ze slovníku se překládají, vlastní text zůstává, jak ho uživatel napsal. */
export function useFoodLabel() {
  const t = useTranslations("foods");
  const ingredient = (value: string) => (isIngredientId(value) ? t(value) : value);
  const entry = (food: FoodEntry) => {
    if (food.kind === "ingredient" && food.ingredient) return ingredient(food.ingredient);
    return food.ingredient ? `${food.label} (${ingredient(food.ingredient)})` : food.label;
  };
  return { ingredient, entry };
}
