import { z } from "zod";
import { isIngredientId, type IngredientId } from "./foods";
import type { RawLine } from "./recipes";
import { allergenSchema, categorySchema } from "./schemas";
import { syncedLog, syncedRequest } from "./synced-log";

export const MAX_RECIPES = 200;
export const MAX_LINES = 60;
export const NOTE_MAX = 6000;

const text = (max: number) => z.string().trim().min(1).max(max);
const lineSchema = z.object({
  /** Surovina, kterou slovník mezitím přestal znát, zůstane jako obyčejný název. */
  ingredient: z.string().max(40).nullable().transform((id): IngredientId | null => (id && isIngredientId(id) ? id : null)),
  name: text(100),
  perPerson: z.number().positive().max(100_000).nullable(),
  unit: z.enum(["g", "ml", "pcs"]),
  category: categorySchema,
  allergens: z.array(allergenSchema).max(20),
  text: z.string().max(600).optional(),
  note: z.string().max(200).nullable().optional(),
}) satisfies z.ZodType<RawLine>;

/** Uložený recept. Z webu si necháváme suroviny a odkaz, postup zůstává na původní stránce. */
export const savedRecipeSchema = z.object({
  id: z.uuid(),
  name: text(60),
  raw: z.array(lineSchema).min(1).max(MAX_LINES),
  /** Množství v `raw` je na osobu, nebo na celou dávku, když recept počet porcí neříká. */
  scale: z.enum(["persons", "batches"]),
  servings: z.number().int().min(1).max(100).nullable(),
  url: z.url({ protocol: /^https?$/ }).max(2000).nullable(),
  /** Postup nebo poznámka od uživatele. */
  note: z.string().max(NOTE_MAX).nullable(),
  /** Odkud suroviny jsou, když je četla nebo navrhla AI. */
  ai: z.enum(["dish", "page", "photo", "text"]).nullable(),
  foreign: z.boolean(),
  savedAt: z.iso.datetime(),
});
export type SavedRecipe = Omit<z.infer<typeof savedRecipeSchema>, "raw"> & { raw: RawLine[] };
export const recipeRequestSchema = syncedRequest(savedRecipeSchema, MAX_RECIPES);

export const newestRecipes = (items: SavedRecipe[]) => [...items].sort((a, b) => b.savedAt.localeCompare(a.savedAt));

export const recipeBook = syncedLog<SavedRecipe>({
  storageKey: "kosik.recepty.v1", schema: savedRecipeSchema, endpoint: "/api/recepty",
  trim: (items) => newestRecipes(items).slice(0, MAX_RECIPES),
});

/** Přepočet surovin, když se změní počet porcí, na který recept je. null = celá dávka. */
export const rescale = <T extends RawLine>(raw: T[], from: number | null, to: number | null): T[] =>
  from === to ? raw : raw.map((l) => (l.perPerson === null ? l : { ...l, perPerson: (l.perPerson * (from ?? 1)) / (to ?? 1) }));
