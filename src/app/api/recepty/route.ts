import { recipeRequestSchema } from "@/lib/recipe-book";
import { syncRecipes } from "@/lib/recipe-server";
import { syncedRoute } from "@/lib/synced-route";

export const POST = syncedRoute("Recepty", recipeRequestSchema, syncRecipes);
