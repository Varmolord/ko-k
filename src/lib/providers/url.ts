import "server-only";
import { createHash } from "node:crypto";
import { hostLabel } from "../deals";
import { parseProductPage } from "../product-page";
import { loadPage } from "../load-page";
import type { LoadResult, ProductProvider } from "./types";

/** Obecný adaptér pro stránku libovolného obchodu: schema.org/Product, pak Open Graph. */
export const urlProvider: ProductProvider = {
  id: "url",
  accepts: () => true,
  async load(url): Promise<LoadResult> {
    const loaded = await loadPage(url);
    if (!loaded.ok) return loaded;
    const { page } = loaded;
    const found = parseProductPage(page.body);
    if (!found) return { ok: false, problem: "noProduct" };
    return {
      ok: true,
      item: {
        key: `url-${createHash("sha256").update(page.url.href).digest("hex").slice(0, 16)}`,
        name: found.name, brand: found.brand, source: "url", url: page.url.href, loadedAt: new Date().toISOString(),
        price: found.price, foreignCurrency: found.foreignCurrency, store: hostLabel(page.url.hostname), inStock: found.inStock, amount: found.amount,
        quality: found.quality, ratingCount: found.ratingCount, nutriscore: null, facts: null, durability: found.durability, warranty: found.warranty,
        extra: found.extra.slice(0, 40), allergens: null, traces: [], ingredients: null, category: null, manual: [],
      },
    };
  },
};
