"use client";

import { Camera, Heart } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { loadRecipe, readPhoto, suggestDish, type LinkProblem, type PhotoProblem } from "@/app/nakoupit/actions";
import { findByCode } from "@/app/pridat/actions";
import { Plate } from "@/components/art";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import { ProductHit } from "@/features/add/product-hit";
import { FileButton } from "@/features/wallet/file-button";
import { dishArt } from "@/lib/art";
import { typedLink } from "@/lib/find-link";
import { aiToRaw } from "@/lib/ingredient-lines";
import type { OffProduct } from "@/lib/open-food-facts";
import { readCode } from "@/lib/read-code";
import { findRecipe, parseDish, recipeIds, recipeLines, type RecipeId } from "@/lib/recipes";
import { shrinkImage } from "@/lib/shrink-image";
import { normalizeText } from "@/lib/text";
import { MyRecipesLink } from "@/features/recipes/my-recipes-link";
import { AiNotice, AiProblemMessage, type Problem } from "./ai-messages";
import { ShoppingPlan, type Plan } from "./shopping-plan";

type State =
  | { step: "start"; problem?: { from: "dish"; reason: Problem } | { from: "link"; reason: LinkProblem; link: string } | { from: "photo"; reason: PhotoProblem | "unreadable" } }
  | { step: "pending"; from: "dish" | "link" | "photo" }
  | { step: "plan"; plan: Plan }
  /** Výrobek podle čárového kódu na fotce. Fotka čeká, kdyby ji uživatel chtěl přečíst celou. */
  | { step: "product"; product: OffProduct; image: string; added: string | null };

export function DishMode({ link, photoFirst, dish: known }: { link: string | null; photoFirst: boolean; dish: RecipeId | null }) {
  const t = useTranslations("shop");
  const r = useTranslations("recipe");
  const names = useTranslations("dishes");
  const { addItem, data: { profile } } = useUserData();
  const [text, setText] = useState(link ?? "");
  const [state, setState] = useState<State>(known ? { step: "plan", plan: { name: names(known), raw: recipeLines(known), scale: "persons", count: profile.householdSize ?? 2 } } : link ? { step: "pending", from: "link" } : { step: "start" });
  const field = useRef<HTMLInputElement>(null);
  const photo = useRef<HTMLDivElement>(null);

  const rated = (list: typeof profile.likes) => new Set(list.map((e) => normalizeText(e.label)));
  const liked = rated(profile.likes);
  const disliked = rated(profile.dislikes);
  const favourites = profile.likes.filter((e) => e.love && e.kind === "dish");
  const favouriteRecipes = favourites.map((e) => findRecipe(e.label));
  const quick = recipeIds
    .filter((id) => !favouriteRecipes.includes(id) && !disliked.has(normalizeText(names(id))))
    .sort((a, b) => Number(liked.has(normalizeText(names(b)))) - Number(liked.has(normalizeText(names(a)))))
    .slice(0, 8);

  const show = (plan: Plan) => setState({ step: "plan", plan });
  const home = profile.householdSize ?? 2;

  const prepare = async (typed: string) => {
    const { dish, persons } = parseDish(typed.slice(0, 120));
    if (dish.length < 2) return;
    setText(dish);
    const count = persons ?? home;
    const recipe = findRecipe(dish);
    if (recipe) return show({ name: names(recipe), raw: recipeLines(recipe), scale: "persons", count });
    setState({ step: "pending", from: "dish" });
    const answer = await suggestDish(dish).catch(() => ({ ok: false as const, reason: "failed" as const }));
    if (!answer.ok) return setState({ step: "start", problem: { from: "dish", reason: answer.reason } });
    show({ name: answer.dish.dish, ai: "dish", scale: "persons", count, raw: answer.dish.ingredients.map((i) => aiToRaw({ ...i, amount: i.amountPerPerson })) });
  };

  const load = (address: string) => {
    setText(address);
    setState({ step: "pending", from: "link" });
    void fetchRecipe(address);
  };
  const fetchRecipe = async (address: string) => {
    const answer = await loadRecipe(address).catch(() => ({ ok: false as const, reason: "unreachable" as const }));
    if (!answer.ok) return setState({ step: "start", problem: { from: "link", reason: answer.reason, link: address } });
    const { name, raw, servings, fromAi, ...source } = answer.recipe;
    show({
      name, raw, ai: fromAi ? "page" : undefined, recipe: { ...source, servings },
      scale: servings ? "persons" : "batches", count: servings ? Math.min(20, profile.householdSize ?? servings) : 1,
    });
  };

  const readWithAi = async (image: string) => {
    setState({ step: "pending", from: "photo" });
    const answer = await readPhoto(image).catch(() => ({ ok: false as const, reason: "failed" as const }));
    if (!answer.ok) return setState({ step: "start", problem: { from: "photo", reason: answer.reason } });
    const { kind, dish, raw } = answer.plan;
    show(kind === "dish"
      ? { name: dish || r("photoDish"), raw, ai: "photo", scale: "persons", count: home }
      : { name: r(kind === "list" ? "photoList" : "photoProducts"), raw, ai: "photo", scale: "none", count: 1, products: kind === "products" });
  };
  const readFile = async (file: File) => {
    setState({ step: "pending", from: "photo" });
    let image: string;
    try {
      image = await shrinkImage(file);
    } catch {
      return setState({ step: "start", problem: { from: "photo", reason: "unreadable" } });
    }
    // Čárový kód přečte zařízení samo a výrobek najde databáze, AI k tomu není potřeba.
    const code = await readCode(file).catch(() => null);
    if (code?.type === "ean13" || code?.type === "ean8") {
      const hit = await findByCode(code.value).catch(() => null);
      if (hit?.ok) return setState({ step: "product", product: hit.product, image, added: null });
    }
    await readWithAi(image);
  };

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (photoFirst) photo.current?.querySelector("input")?.focus();
    if (!link) return;
    // Adresa se vyčistí, aby obnovení stránky nenačítalo recept znovu.
    window.history.replaceState(null, "", "/nakoupit");
    void fetchRecipe(link);
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const address = typedLink(text);
    if (address) load(address);
    else void prepare(text);
  };
  const again = () => {
    setText("");
    setState({ step: "start" });
    requestAnimationFrame(() => field.current?.focus());
  };

  if (state.step === "plan") return <ShoppingPlan plan={state.plan} onAgain={again} />;
  if (state.step === "product") {
    return (
      <div className="grid max-w-2xl gap-5">
        {state.added === null ? (
          <ProductHit
            product={state.product}
            onAdd={(name, category) => {
              addItem({ name, category: category ?? "other", quantity: 1, store: null });
              setState({ ...state, added: name });
            }}
          />
        ) : <p role="status" className="text-lg font-semibold break-words">{r("productAdded", { name: state.added })}</p>}
        <div className="flex flex-wrap gap-3">
          {state.added !== null && <Button asChild><Link href="/seznam">{t("openList")}</Link></Button>}
          <Button variant="outline" onClick={() => readWithAi(state.image)}>{r("wholePhoto")}</Button>
          <Button variant="ghost" onClick={again}>{r("again")}</Button>
        </div>
      </div>
    );
  }

  const pending = state.step === "pending";
  const problem = state.step === "start" ? state.problem : undefined;
  return (
    <div className="grid gap-8">
      <div className="grid max-w-2xl gap-4 xl:max-w-none xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-end">
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end sm:gap-3">
          <label className="grid gap-1 text-lg font-semibold">
            {r("label")}
            <Input
              ref={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder={r("placeholder")}
              autoComplete="off" className="h-13 text-lg font-normal"
            />
          </label>
          <Button type="submit" className="h-13 text-lg" disabled={pending}>{t("dish.submit")}</Button>
        </form>
        <div ref={photo} className={photoFirst ? "max-xl:order-first" : undefined}>
          <FileButton icon={<Camera />} title={r("photo")} hint={r("photoHint")} disabled={pending} onFile={readFile} />
        </div>
      </div>

      <div role="status" className="empty:hidden">
        {pending && <p className="text-lg font-semibold">{r(`pending.${state.from}`)}</p>}
        {problem?.from === "dish" && <AiProblemMessage problem={problem.reason} kind="dish" />}
        {problem && problem.from !== "dish" && (
          <div className="grid max-w-prose justify-items-start gap-2 rounded-md border-2 border-input bg-card px-4 py-3">
            <p className="font-semibold">{problem.from === "link" ? r(`linkProblem.${problem.reason}`) : r(`photoProblem.${problem.reason}`)}</p>
            {problem.from === "link" && problem.reason === "product" ? (
              <Button asChild><Link href={`/porovnavac?druh=produkt&url=${encodeURIComponent(problem.link)}`}>{r("toCompare")}</Link></Button>
            ) : <p>{r(problem.reason === "off" || problem.reason === "limit" ? "nextWithoutAi" : problem.from === "link" ? "nextLink" : "nextPhoto")}</p>}
          </div>
        )}
      </div>

      {!pending && (
        <section className="grid gap-3">
          <MyRecipesLink />
          {favourites.length > 0 && (
            <>
              <h2>{t("dish.favourites")}</h2>
              <DishGrid dishes={favourites.map((e) => e.label)} love onPick={prepare} />
            </>
          )}
          <h2 className={favourites.length > 0 ? "mt-4" : undefined}>{t("dish.quick")}</h2>
          <DishGrid dishes={quick.map((id) => names(id))} onPick={prepare} />
          <AiNotice kind="dish" />
        </section>
      )}
    </div>
  );
}

function DishGrid({ dishes, love, onPick }: { dishes: string[]; love?: boolean; onPick: (dish: string) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {dishes.map((dish) => (
        <li key={dish}>
          <button type="button" onClick={() => onPick(dish)} className="relative grid h-full w-full content-start justify-items-center gap-2.5 rounded-lg bg-card px-3 pt-3.5 pb-4 text-center leading-tight font-bold hover:bg-accent">
            <Plate art={dishArt(dish)} className="size-28" />
            <span className="max-w-full break-words">{dish}</span>
            {love && <Heart className="absolute top-3 right-3 size-5 fill-current text-destructive" aria-hidden />}
          </button>
        </li>
      ))}
    </ul>
  );
}
