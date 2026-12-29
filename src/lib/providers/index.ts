import "server-only";
import { parsePublicUrl } from "../safe-fetch";
import { openFoodFactsProvider } from "./open-food-facts";
import { feedsEnabled, productFeedProvider } from "./product-feed";
import type { Candidate, LoadResult, ProductProvider } from "./types";
import { urlProvider } from "./url";

/** Pořadí rozhoduje u odkazů: adaptér konkrétního obchodu patří před obecný `urlProvider`. */
const providers = (): ProductProvider[] => [openFoodFactsProvider, ...(feedsEnabled() ? [productFeedProvider] : []), urlProvider];

export async function loadFromUrl(input: string): Promise<LoadResult> {
  let url: URL;
  try {
    url = parsePublicUrl(input);
  } catch {
    return { ok: false, problem: "invalid" };
  }
  const provider = providers().find((p) => p.load && p.accepts?.(url));
  return provider?.load ? provider.load(url) : { ok: false, problem: "noProduct" };
}

/** null = nic jsme nenašli a některý zdroj neodpověděl, takže nejde tvrdit, že produkt neexistuje. */
async function collect(run: (p: ProductProvider) => Promise<Candidate[] | null> | undefined): Promise<Candidate[] | null> {
  const results = await Promise.all(providers().flatMap((p) => run(p) ?? []));
  const found = results.flatMap((r) => r ?? []);
  return !found.length && results.includes(null) ? null : found;
}
/** `noFood`: potraviny už máme z katalogu, zbývají nabídky partnerů. */
export const searchByName = (query: string, noFood = false) => collect((p) => (noFood && p === openFoodFactsProvider ? undefined : p.search?.(query)));
export const searchSimilar = (category: string) => collect((p) => p.similar?.(category));
