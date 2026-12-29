"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { findProducts } from "@/app/nakoupit/actions";
import { useUserData } from "@/components/user-data";
import { ProductList } from "@/features/products/product-list";
import type { OffProduct } from "@/lib/open-food-facts";
import type { Category } from "@/lib/schemas";

/** Skutečné výrobky z Open Food Facts. Co obsahuje alergen z profilu, se neukáže. */
export function RealProducts({ query, category }: { query: string; category: Category }) {
  const t = useTranslations();
  const { addItems } = useUserData();
  const [products, setProducts] = useState<OffProduct[] | null | undefined>();

  useEffect(() => {
    let active = true;
    findProducts(query).catch(() => null).then((found) => active && setProducts(found));
    return () => {
      active = false;
    };
  }, [query]);

  if (products === undefined) return <p role="status">{t("shop.real.loading")}</p>;
  if (products === null) return <p role="status">{t("shop.real.failed")}</p>;
  return (
    <div className="grid gap-3 rounded-md bg-background p-4">
      <ProductList products={products} category={category} onAdd={(name) => addItems([{ name, category, quantity: 1, store: null }])} />
    </div>
  );
}
