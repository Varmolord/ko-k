"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Plate } from "@/components/art";
import { Empty } from "@/components/empty";
import { notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import { ShoppingPlan } from "@/features/shopping/shopping-plan";
import { plateArt } from "@/lib/art";
import { MAX_RECIPES, recipeBook, type SavedRecipe } from "@/lib/recipe-book";
import { buildShopping } from "@/lib/recipes";
import { normalizeText } from "@/lib/text";
import { AddRecipe } from "./add-recipe";
import { RecipeEditor } from "./recipe-editor";
import { useRecipes } from "./use-recipes";

const onHash = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};
/** Otevřený recept je v adrese za mřížkou, takže tlačítko Zpět v telefonu funguje samo. */
const open = (part: string) => {
  window.location.hash = part;
  window.scrollTo(0, 0);
};
/** Totéž bez kroku zpátky: na vyplněný formulář ani smazaný recept se vracet nemá smysl. */
const swap = (part: string) => {
  window.location.replace(`#${part}`);
  window.scrollTo(0, 0);
};
const SEARCH_FROM = 7;

export function RecipesView() {
  const t = useTranslations("recipes");
  const { ready } = useUserData();
  const recipes = useRecipes();
  const hash = useSyncExternalStore(onHash, () => window.location.hash.slice(1), () => "");
  useEffect(() => {
    void recipeBook.sync();
  }, []);
  if (!ready) return <h1>{t("title")}</h1>;
  if (hash === "novy") return <div className="grid gap-6"><h1>{t("add")}</h1><AddRecipe onSaved={swap} onCancel={() => open("")} /></div>;
  const recipe = recipes.find((r) => r.id === hash);
  return recipe ? <Detail key={recipe.id} recipe={recipe} /> : <List recipes={recipes} />;
}

function List({ recipes }: { recipes: SavedRecipe[] }) {
  const t = useTranslations("recipes");
  const { data: { profile, health } } = useUserData();
  const [query, setQuery] = useState("");
  const text = normalizeText(query);
  // Hledá se i v surovinách: "co udělat z cukety".
  const shown = recipes.filter((r) => !text || normalizeText(r.name).includes(text) || r.raw.some((l) => normalizeText(l.name).includes(text)));
  const forbidden = (r: SavedRecipe) => buildShopping(r.raw, 1, profile, health).some((l) => l.allergens.length + l.diets.length > 0);
  const add = <Button className="h-13 text-lg font-bold" onClick={() => open("novy")}><Plus aria-hidden />{t("add")}</Button>;
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1>{t("title")}</h1>
        {recipes.length > 0 && recipes.length < MAX_RECIPES && add}
      </div>
      {recipes.length >= MAX_RECIPES && <p>{t("full")}</p>}
      {recipes.length === 0 && <Empty title={t("empty")} text={t("emptyText")}>{add}</Empty>}
      {recipes.length >= SEARCH_FROM && <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("search")} placeholder={t("search")} className="max-w-xl" />}
      <p role="status" className="empty:hidden">{text && shown.length === 0 && t("nothing")}</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {shown.map((r) => (
          <li key={r.id}>
            <a href={`#${r.id}`} className="grid h-full content-start justify-items-center gap-2 rounded-lg bg-card px-3 pt-3.5 pb-4 text-center leading-tight hover:bg-accent">
              <Plate art={plateArt(r.name, r.raw)} className="size-24" />
              <strong className="max-w-full break-words">{r.name}</strong>
              <span className="max-w-full text-sm break-words text-muted-foreground">{r.url ? new URL(r.url).hostname.replace(/^www\./, "") : t("ingredients", { count: r.raw.length })}</span>
              {forbidden(r) && <span className="text-sm font-semibold text-destructive">{t("forbidden")}</span>}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Detail({ recipe }: { recipe: SavedRecipe }) {
  const t = useTranslations("recipes");
  const undo = useTranslations("comfort")("undo");
  const { data: { profile } } = useUserData();
  const [editing, setEditing] = useState(false);
  const { url, servings } = recipe;
  if (editing) {
    return (
      <div className="grid gap-6">
        <h1>{t("edit")}</h1>
        <RecipeEditor start={recipe} onCancel={() => setEditing(false)} onSave={(next) => { void recipeBook.save(next); setEditing(false); notice.show(t("saved")); }} />
      </div>
    );
  }
  const remove = () => {
    void recipeBook.remove(recipe.id);
    swap("");
    notice.show(t("removed", { name: recipe.name }), { label: undo, run: () => void recipeBook.save(recipe) });
  };
  return (
    <div className="grid gap-6">
      <h1 className="sr-only">{t("title")}</h1>
      <ShoppingPlan
        // Po úpravě se výběr surovin počítá znovu.
        key={`${recipe.savedAt} ${recipe.raw.length} ${servings}`} againLabel={t("back")} onAgain={() => open("")}
        plan={{
          name: recipe.name, raw: recipe.raw, scale: recipe.scale, saved: true, ai: recipe.ai ?? undefined,
          count: recipe.scale === "persons" ? Math.min(20, profile.householdSize ?? servings ?? 2) : 1,
          recipe: url ? { url, host: new URL(url).hostname.replace(/^www\./, ""), servings, foreign: recipe.foreign } : undefined,
        }}
      >
        {recipe.note && (
          <section className="grid gap-2 rounded-lg bg-card p-5">
            <h2 className="text-lg">{t("note")}</h2>
            <p className="max-w-prose break-words whitespace-pre-line">{recipe.note}</p>
          </section>
        )}
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setEditing(true)}><Pencil aria-hidden />{t("edit")}</Button>
          <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={remove}><Trash2 aria-hidden />{t("remove")}</Button>
        </div>
      </ShoppingPlan>
    </div>
  );
}
