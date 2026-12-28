import "server-only";
import type { CompareItem } from "../schemas";
import { parsePublicUrl } from "../safe-fetch";
import { openFoodFactsProvider } from "./open-food-facts";
import type { LoadResult, ProductProvider } from "./types";
import { urlProvider } from "./url";

/** Pořadí rozhoduje u odkazů: adaptér konkrétního obchodu patří před obecný `urlProvider`. */
const providers: ProductProvider[] = [openFoodFactsProvider, urlProvider];

export async function loadFromUrl(input: string): Promise<LoadResult> {
  let url: URL;
  try {
    url = parsePublicUrl(input);
  } catch {
    return { ok: false, problem: "invalid" };
  }
  const provider = providers.find((p) => p.load && p.accepts?.(url));
  return provider?.load ? provider.load(url) : { ok: false, problem: "noProduct" };
}

/** null jen tehdy, když neodpověděl žádný zdroj. */
async function collect(run: (p: ProductProvider) => Promise<CompareItem[] | null> | undefined): Promise<CompareItem[] | null> {
  const results = await Promise.all(providers.flatMap((p) => run(p) ?? []));
  const answered = results.filter((r) => r !== null);
  return results.length && !answered.length ? null : answered.flat();
}
export const searchByName = (query: string) => collect((p) => p.search?.(query));
export const searchSimilar = (category: string) => collect((p) => p.similar?.(category));
