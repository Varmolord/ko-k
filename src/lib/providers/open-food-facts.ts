import "server-only";
import { searchProducts, similarProducts, type OffProduct } from "../open-food-facts";
import { parseAmount } from "../product-page";
import { productUrl } from "../product-db";
import type { Candidate, ProductProvider } from "./types";

/** Potraviny. Databáze nezná ceny ani hodnocení zákazníků, umí Nutri-Score a alergeny. */
export const toItem = (p: OffProduct): Candidate => ({
  key: `off-${p.code}`, name: p.name, brand: p.brand, source: "off",
  url: productUrl(p.db, p.code), loadedAt: new Date().toISOString(),
  price: null, store: null, foreignCurrency: null, inStock: null, amount: parseAmount(p.quantity ?? "") ?? parseAmount(p.name),
  quality: null, ratingCount: null, nutriscore: p.nutriscore, facts: p.facts, durability: null, warranty: null, extra: [],
  allergens: p.allergens, traces: p.traces, ingredients: p.ingredients, category: p.category, manual: [], image: p.image,
});

export const openFoodFactsProvider: ProductProvider = {
  id: "open-food-facts",
  search: async (query) => (await searchProducts(query))?.map(toItem) ?? null,
  similar: async (category) => (await similarProducts(category))?.map(toItem) ?? null,
};
