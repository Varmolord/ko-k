"use client";

import { ChevronRight, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { MaterialAdvice } from "@/components/material-advice";
import { brandFor } from "@/lib/goals";
import { categoryFor } from "@/lib/art";
import { healthConflicts, isDisliked } from "@/lib/frequent";
import { purchaseHistory } from "@/lib/purchase-history";
import type { Category } from "@/lib/schemas";
import { suggestGoods } from "@/lib/suggest";
import { findReal, type RealResults } from "./actions";
import { CatalogList } from "./catalog-list";
import { OfferList } from "./offer-list";
import { ProductList } from "./product-list";
import { SourceNote } from "./source-note";
import { useCatalog } from "./use-catalog";

const SHOWN = 8;

/** Co nabídnout, zatímco člověk píše: nejdřív obecné suroviny a jeho zvyky, pod nimi skutečné výrobky s fotkami. */
export function ProductSearch({ query, onAdd }: { query: string; onAdd: (name: string, category: Category | null) => void }) {
  const t = useTranslations("product");
  const locale = useLocale() === "en" ? "en" : "cs";
  const { data: { profile, health } } = useUserData();
  const history = useSyncExternalStore(purchaseHistory.subscribe, purchaseHistory.get, purchaseHistory.getServer);
  const wanted = query.trim();
  const { products, more, status } = useCatalog({ q: wanted });
  if (wanted.length < 2) return null;

  const allowed = ({ name }: { name: string }) => {
    const { allergens, diets } = healthConflicts(name, health);
    return allergens.length + diets.length === 0 && !isDisliked(name, profile.dislikes);
  };
  const simple = suggestGoods(wanted, locale, history, 10).filter(allowed).slice(0, 4).flatMap((s) => {
    const brand = brandFor(s.name, profile.brands);
    return brand ? [{ ...s, name: `${s.name}, ${brand}`.slice(0, 80) }, s] : [s];
  });
  return (
    <section aria-label={t("search.label", { query: wanted })} className="grid gap-3 rounded-lg bg-card p-3 sm:p-4">
      <MaterialAdvice query={wanted} compare />
      {simple.length > 0 && (
        <ul className="-mx-3 flex gap-2 overflow-x-auto px-3 py-1 [scrollbar-width:none] sm:-mx-4 sm:px-4 *:shrink-0">
          {simple.map((s) => (
            <li key={s.name} className="max-w-full">
              <button type="button" aria-label={t("catalog.add", { name: s.name })} onClick={() => onAdd(s.name, s.category)} className="flex min-h-12 max-w-full items-center gap-2 rounded-full bg-secondary py-1 pr-3 pl-1.5 text-left font-semibold hover:bg-accent">
                <Tile name={s.name} category={s.category} className="size-9 rounded-full" />
                <span className="min-w-0 truncate">{s.name}</span><Plus className="size-4.5 shrink-0 text-primary" strokeWidth={3} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <CatalogList products={products} limit={SHOWN} onAdd={onAdd} />
      <p role="status" className="empty:hidden">{products.length ? "" : status === "loading" ? t("search.loading") : status === "failed" ? t("catalog.failed") : simple.length ? "" : t("catalog.none")}</p>
      {(more || products.length > SHOWN) && <Link href={`/produkty?q=${encodeURIComponent(wanted)}`} className="inline-flex min-h-11 items-center gap-1 justify-self-start font-semibold text-primary">{t("catalog.all")}<ChevronRight className="size-5" aria-hidden /></Link>}
      {products.length > 0 && <SourceNote db="food" prices />}
      {status !== "loading" && products.length < 3 && <LiveSearch key={wanted} query={wanted} onAdd={onAdd} />}
    </section>
  );
}

/** Když katalog skoro nic nemá, jde se zeptat přímo celé databáze. Ta dovoluje jen pár hledání za minutu, proto na tlačítko. */
function LiveSearch({ query, onAdd }: { query: string; onAdd: (name: string, category: Category | null) => void }) {
  const t = useTranslations("product.search");
  const [result, setResult] = useState<RealResults | "loading" | null>(null);
  if (!result) {
    const search = async () => {
      setResult("loading");
      setResult(await findReal(query).catch((): RealResults => ({ products: null, offers: null })));
    };
    return <Button variant="outline" className="h-auto min-h-12 justify-self-start py-2 whitespace-normal" onClick={search}><Search aria-hidden />{t("start")}</Button>;
  }
  const category = categoryFor(query);
  const offers = result === "loading" ? [] : result.offers ?? [];
  const nothing = result !== "loading" && !offers.length && result.products?.length === 0;
  return (
    <>
      <p role="status" className="empty:hidden">{result === "loading" ? t("loading") : result.products === null ? t("failed") : nothing ? t("none") : ""}</p>
      {offers.length > 0 && <OfferList offers={offers} onAdd={(name) => onAdd(name, categoryFor(name) ?? category)} />}
      {result !== "loading" && result.products && result.products.length > 0 && <ProductList products={result.products} onAdd={onAdd} />}
    </>
  );
}
