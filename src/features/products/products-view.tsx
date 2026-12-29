"use client";

import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { MaterialAdvice } from "@/components/material-advice";
import { Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { useListSteps } from "@/components/use-list-steps";
import { useUserData } from "@/components/user-data";
import { goods } from "@/data/goods";
import type { CatalogKind } from "@/lib/catalog";
import { healthConflicts, isDisliked } from "@/lib/frequent";
import { categorySchema, type Category } from "@/lib/schemas";
import { itemKey } from "@/lib/shopping-list";
import { cn } from "@/lib/utils";
import { CatalogList } from "./catalog-list";
import { ProductSearch } from "./product-search";
import { ProductShelf } from "./product-shelf";
import { SourceNote } from "./source-note";
import { useCatalog } from "./use-catalog";

const examples: Record<Category, string> = { produce: "Jablka", dairy: "Mléko", bakery: "Chléb", pantry: "Rýže", snacks: "Čokoláda", drinks: "Voda", household: "Mýdlo", other: "Zmrzlina" };
const FIRST = 8;

/** Hledání a listování v surovinách a skutečných výrobcích. */
export function ProductsView({ query, department, kinds }: { query: string; department: Category | null; kinds: CatalogKind[] }) {
  const t = useTranslations();
  const user = useUserData();
  const steps = useListSteps(user);
  const [text, setText] = useState(query);
  const add = (name: string, category: Category | null) => steps.add([{ name, category: category ?? "other", quantity: 1, store: null }]);
  if (!user.ready) return <h1>{t("product.catalog.title")}</h1>;
  return (
    <div className="grid gap-6">
      <h1>{department ? t(`categories.${department}`) : t("product.catalog.title")}</h1>
      <div className="grid max-w-3xl gap-3">
        <Input type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={80} aria-label={t("product.catalog.label")} placeholder={t("product.catalog.placeholder")} autoComplete="off" className="h-14" />
        {text.trim().length >= 2 && (text === query ? <Results query={text.trim()} onAdd={add} /> : <ProductSearch query={text} onAdd={add} />)}
      </div>
      {text.trim().length < 2 && (department ? <Department department={department} kinds={kinds} onAdd={add} /> : <><ProductShelf /><Departments /></>)}
    </div>
  );
}
/** Dlaždice všech oddělení. */
export function Departments() {
  const t = useTranslations();
  return (
    <section className="grid gap-3">
      <h2>{t("product.catalog.departments")}</h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {categorySchema.options.map((c) => (
          <li key={c}>
            <Link href={`/produkty?oddeleni=${c}`} className="flex min-h-20 items-center gap-4 rounded-lg bg-card px-4 py-3 font-semibold hover:bg-accent">
              <Tile name={examples[c]} category={c} className="size-14" /><span className="min-w-0 flex-1">{t(`categories.${c}`)}</span><ChevronRight className="size-5.5 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Results({ query, onAdd }: { query: string; onAdd: (name: string, category: Category | null) => void }) {
  const t = useTranslations("product");
  const { products, more, status, loadMore } = useCatalog({ q: query });
  return (
    <div className="grid gap-3">
      <MaterialAdvice query={query} compare />
      <p role="status" className="empty:hidden">{products.length ? "" : t(status === "loading" ? "search.loading" : status === "failed" ? "catalog.failed" : "catalog.none")}</p>
      <CatalogList products={products} layout="grid" onAdd={onAdd} />
      {more && <Button variant="outline" className="justify-self-start" onClick={loadMore}>{t("catalog.more")}</Button>}
      {products.length > 0 && <SourceNote db="food" prices />}
    </div>
  );
}

function Department({ department, kinds, onAdd }: { department: Category; kinds: CatalogKind[]; onAdd: (name: string, category: Category | null) => void }) {
  const t = useTranslations("product");
  const locale = useLocale() === "en" ? "en" : "cs";
  const { data: { items, profile, health } } = useUserData();
  const [kind, setKind] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const { products, more, status, loadMore } = useCatalog({ oddeleni: department, druh: kind });
  const onList = new Set(items.filter((i) => !i.done).map((i) => itemKey(i.name)));
  const simple = goods.filter((g) => {
    const { allergens, diets } = healthConflicts(g[locale], health);
    return g.category === department && allergens.length + diets.length === 0 && !isDisliked(g[locale], profile.dislikes);
  });
  return (
    <>
      <Link href="/produkty" className="inline-flex min-h-11 items-center gap-1 justify-self-start font-semibold text-primary"><ChevronLeft className="size-5" aria-hidden />{t("catalog.back")}</Link>
      <section className="grid gap-3">
        <h2>{t("catalog.basics")}</h2>
        <ul className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]">
          {simple.slice(0, all ? undefined : FIRST).map((g) => {
            const have = onList.has(itemKey(g[locale]));
            return (
              <li key={g.cs}>
                <button type="button" aria-pressed={have} disabled={have} onClick={() => onAdd(g[locale], g.category)} className="relative grid w-full justify-items-center gap-1.5 rounded-2xl text-center text-[0.9375rem] leading-tight font-semibold">
                  <Tile name={g[locale]} category={g.category} className={cn("size-16 rounded-[20px] border-3 sm:size-20", have ? "border-primary" : "border-tile")} />
                  <span className="line-clamp-2 w-full break-words hyphens-auto">{g[locale]}</span>
                  {have && <span aria-hidden className="absolute -top-1.5 left-1/2 ml-4 grid size-6.5 place-items-center rounded-full bg-primary text-primary-foreground sm:ml-7"><Check className="size-4" strokeWidth={3.5} /></span>}
                </button>
              </li>
            );
          })}
        </ul>
        {!all && simple.length > FIRST && <Button variant="outline" className="justify-self-start" onClick={() => setAll(true)}>{t("catalog.showAll", { count: simple.length })}</Button>}
      </section>
      {department !== "household" && (
        <section className="grid gap-4">
          <h2>{t("catalog.real")}</h2>
          {kinds.length > 1 && (
            <fieldset className="-mx-4 min-w-0 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
              <legend className="sr-only">{t("catalog.kind")}</legend>
              <div className="flex gap-2 *:max-w-none *:shrink-0 lg:flex-wrap">
                <Choice type="radio" name="druh" checked={kind === null} onChange={() => setKind(null)}>{t("catalog.any")}</Choice>
                {[...kinds].sort((a, b) => b.count - a.count).map((k) => <Choice key={k.id} type="radio" name="druh" checked={kind === k.id} onChange={() => setKind(k.id)}>{k.name.charAt(0).toUpperCase() + k.name.slice(1).replace("/", ", ")}</Choice>)}
              </div>
            </fieldset>
          )}
          <p role="status" className="empty:hidden">{products.length ? "" : t(status === "loading" ? "search.loading" : status === "failed" ? "catalog.failed" : "catalog.none")}</p>
          <CatalogList products={products} layout="grid" onAdd={onAdd} />
          {more && <Button variant="outline" className="justify-self-start" onClick={loadMore}>{t("catalog.more")}</Button>}
          {products.length > 0 && <SourceNote db="food" prices />}
        </section>
      )}
    </>
  );
}
