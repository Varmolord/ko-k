import "server-only";
import { searchProducts, similarProducts, type OffProduct } from "../open-food-facts";
import { parseAmount } from "../product-page";
import type { CompareItem } from "../schemas";
import type { ProductProvider } from "./types";

/** Potraviny. Databáze nezná ceny ani hodnocení zákazníků, umí Nutri-Score a alergeny. */
const toItem = (p: OffProduct): CompareItem => ({
  key: `off-${p.code}`, name: p.name, brand: p.brand, source: "off",
  url: `https://world.openfoodfacts.org/product/${p.code}`, loadedAt: new Date().toISOString(),
  price: null, store: null, foreignCurrency: null, inStock: null, amount: parseAmount(p.quantity ?? "") ?? parseAmount(p.name),
  quality: null, ratingCount: null, nutriscore: p.nutriscore, durability: null, warranty: null, extra: [],
  allergens: p.allergens, traces: p.traces, ingredients: p.ingredients, category: p.category, manual: [],
});

export const openFoodFactsProvider: ProductProvider = {
  id: "open-food-facts",
  search: async (query) => (await searchProducts(query))?.map(toItem) ?? null,
  similar: async (category) => (await similarProducts(category))?.map(toItem) ?? null,
};
