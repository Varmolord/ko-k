import "server-only";
import { createHash } from "node:crypto";
import { parseProductPage } from "../product-page";
import { isAllowedByRobots } from "../robots";
import { safeFetch, SafeFetchError, USER_AGENT } from "../safe-fetch";
import type { LoadResult, ProductProvider } from "./types";

const robotsCache = new Map<string, { until: number; text: string | null }>();

/** null = robots.txt se nepodařilo ověřit, a proto stránku nestahujeme. Chybějící soubor nic nezakazuje. */
async function robotsFor(origin: string): Promise<string | null> {
  const cached = robotsCache.get(origin);
  if (cached && cached.until > Date.now()) return cached.text;
  let text: string | null = null;
  try {
    const page = await safeFetch(`${origin}/robots.txt`, { accept: "text/plain,*/*", maxBytes: 600_000, timeout: 5000 });
    if (page.status >= 200 && page.status < 300) text = page.body;
    else if (page.status >= 400 && page.status < 500 && page.status !== 429) text = "";
  } catch {
    text = null;
  }
  if (robotsCache.size > 500) robotsCache.clear();
  robotsCache.set(origin, { until: Date.now() + (text === null ? 60_000 : 3_600_000), text });
  return text;
}
const allowed = async (url: URL) => {
  const robots = await robotsFor(url.origin);
  return robots !== null && isAllowedByRobots(robots, USER_AGENT, url.pathname + url.search);
};

/** Obecný adaptér pro stránku libovolného obchodu: schema.org/Product, pak Open Graph. */
export const urlProvider: ProductProvider = {
  id: "url",
  accepts: () => true,
  async load(url): Promise<LoadResult> {
    try {
      if (!(await allowed(url))) return { ok: false, problem: "robots" };
      const page = await safeFetch(url.href);
      // Po přesměrování jinam platí pravidla cílového webu.
      if (page.url.origin !== url.origin && !(await allowed(page.url))) return { ok: false, problem: "robots" };
      if (page.status === 401 || page.status === 403 || page.status === 429 || page.status === 503) return { ok: false, problem: "refused" };
      if (page.status !== 200) return { ok: false, problem: "unreachable" };
      const found = /html/i.test(page.type) ? parseProductPage(page.body) : null;
      if (!found) return { ok: false, problem: "noProduct" };
      return {
        ok: true,
        item: {
          key: `url-${createHash("sha256").update(page.url.href).digest("hex").slice(0, 16)}`,
          name: found.name, brand: found.brand, source: "url", url: page.url.href, loadedAt: new Date().toISOString(),
          price: found.price, foreignCurrency: found.foreignCurrency, amount: found.amount,
          quality: found.quality, ratingCount: found.ratingCount, nutriscore: null, durability: found.durability, warranty: found.warranty,
          extra: found.extra.slice(0, 40), allergens: null, traces: [], ingredients: null, category: null, manual: [],
        },
      };
    } catch (error) {
      const problem = error instanceof SafeFetchError ? error.problem : "failed";
      return { ok: false, problem: problem === "invalid" || problem === "blocked" ? "invalid" : "unreachable" };
    }
  },
};
