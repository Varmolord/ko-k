import "server-only";
import { z } from "zod";
import type { Session } from "./account";
import { check } from "./list-server";
import { MAX_RECIPES, savedRecipeSchema, type recipeRequestSchema, type SavedRecipe } from "./recipe-book";

/** Vadný řádek vynecháme, nesmí shodit celou kuchařku. */
const readRecipes = (rows: unknown): SavedRecipe[] => z.array(z.object({ data: z.unknown() })).parse(rows).flatMap((row) => savedRecipeSchema.safeParse(row.data).data ?? []);

export async function syncRecipes({ supabase, userId }: Pick<Session, "supabase" | "userId">, { clear, save, remove }: Omit<z.infer<typeof recipeRequestSchema>, "user">): Promise<SavedRecipe[]> {
  const mine = () => supabase.from("recipes").delete().eq("user_id", userId);
  if (clear) check(await mine());
  else if (remove.length) check(await mine().in("id", remove));
  if (save.length) check(await supabase.from("recipes").upsert(save.map((r) => ({ id: r.id, user_id: userId, name: r.name, data: r, saved_at: r.savedAt })), { onConflict: "id" }));
  const rows = await supabase.from("recipes").select("data").eq("user_id", userId).order("saved_at", { ascending: false }).limit(MAX_RECIPES);
  check(rows);
  return readRecipes(rows.data);
}
