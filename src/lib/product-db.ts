/** Otevřené databáze výrobků, které provozuje Open Food Facts. Klíče odpovídají product_type v jejich API. */
export const productDbs = {
  food: { name: "Open Food Facts", site: "openfoodfacts.org" },
  beauty: { name: "Open Beauty Facts", site: "openbeautyfacts.org" },
  petfood: { name: "Open Pet Food Facts", site: "openpetfoodfacts.org" },
  product: { name: "Open Products Facts", site: "openproductsfacts.org" },
} as const;
export type ProductDb = keyof typeof productDbs;
export const productDbIds = Object.keys(productDbs) as [ProductDb, ...ProductDb[]];

export const productUrl = (db: ProductDb, code: string) => `https://world.${productDbs[db].site}/product/${code}`;

const imageHosts = new Set<string>(productDbIds.map((db) => `images.${productDbs[db].site}`));

/** Fotku pustíme jen ze serverů databází. Cizí adresa v datech znamená žádnou fotku. */
export function allowedImage(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 500 || !URL.canParse(input)) return null;
  const url = new URL(input);
  return url.protocol === "https:" && !url.port && !url.username && !url.password && imageHosts.has(url.hostname) ? url.href : null;
}

/** Do které databáze míří přesměrování. Jiné domény nás nezajímají. */
export function dbOfRedirect(location: string | null): ProductDb | null {
  if (!location || !URL.canParse(location)) return null;
  const url = new URL(location);
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  return productDbIds.find((db) => url.hostname.endsWith(`.${productDbs[db].site}`)) ?? null;
}
