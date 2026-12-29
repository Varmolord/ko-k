"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { categoryFor } from "@/lib/art";
import type { Category } from "@/lib/schemas";
import { findReal, type RealResults } from "./actions";
import { OfferList } from "./offer-list";
import { ProductList } from "./product-list";

/** Tlačítko, které k napsanému slovu najde skutečné produkty s fotkami. Samo nic nehledá. */
export function ProductSearch({ query, onAdd }: { query: string; onAdd: (name: string, category: Category | null) => void }) {
  const t = useTranslations("product.search");
  const [found, setFound] = useState<{ query: string; result: RealResults | "loading" } | null>(null);
  const wanted = query.trim();
  if (wanted.length < 2) return null;

  // Výsledky patří ke slovu, pro které se hledaly. Po změně textu se znovu nabídne tlačítko.
  if (found?.query !== wanted) {
    const search = async () => {
      setFound({ query: wanted, result: "loading" });
      const result = await findReal(wanted).catch((): RealResults => ({ products: null, offers: null }));
      setFound((now) => (now?.query === wanted ? { query: wanted, result } : now));
    };
    return <Button variant="outline" className="h-auto min-h-12 justify-self-start py-2 whitespace-normal" onClick={search}><Search aria-hidden />{t("start")}</Button>;
  }

  const { result } = found;
  const category = categoryFor(wanted);
  const offers = result === "loading" ? [] : result.offers ?? [];
  const nothing = result !== "loading" && !offers.length && result.products?.length === 0;
  return (
    <section aria-label={t("label", { query: wanted })} className="grid gap-3 rounded-lg bg-card p-4 sm:p-5">
      <p role="status" className="empty:hidden">{result === "loading" ? t("loading") : result.products === null ? t("failed") : nothing ? t("none") : ""}</p>
      {offers.length > 0 && <OfferList offers={offers} onAdd={(name) => onAdd(name, categoryFor(name) ?? category)} />}
      {result !== "loading" && result.products && result.products.length > 0 && <ProductList products={result.products} onAdd={onAdd} />}
    </section>
  );
}
