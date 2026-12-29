import { useTranslations } from "next-intl";
import { productDbs, type ProductDb } from "@/lib/product-db";

/** Povinné uvedení zdroje: údaje ODbL, fotky CC BY-SA. */
export function SourceNote({ db, prices }: { db: ProductDb; prices?: boolean }) {
  const t = useTranslations("product");
  const link = (href: string) => function SourceLink(text: React.ReactNode) {
    return <a href={href} target="_blank" rel="noreferrer" className="underline">{text}</a>;
  };
  return (
    <p className="text-sm text-muted-foreground">
      {t.rich(prices ? "sourcePrices" : "source", {
        name: productDbs[db].name, db: link(`https://world.${productDbs[db].site}`), prices: link("https://prices.openfoodfacts.org"),
        odbl: link("https://opendatacommons.org/licenses/odbl/1-0/"), cc: link("https://creativecommons.org/licenses/by-sa/3.0/deed.cs"),
      })}
    </p>
  );
}
