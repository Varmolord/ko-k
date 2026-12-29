import { useMemo, useSyncExternalStore } from "react";
import { newestRecipes, recipeBook } from "@/lib/recipe-book";

export function useRecipes() {
  const items = useSyncExternalStore(recipeBook.subscribe, recipeBook.get, recipeBook.getServer);
  return useMemo(() => newestRecipes(items), [items]);
}
