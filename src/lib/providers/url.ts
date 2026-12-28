import "server-only";
import { createHash } from "node:crypto";
import { hostLabel } from "../deals";
import { parseProductPage } from "../product-page";
import { isAllowedByRobots } from "../robots";
import { safeFetch, SafeFetchError, USER_AGENT } from "../safe-fetch";
import type { LoadProblem, LoadResult, ProductProvider } from "./types";

const isRefusal = (status: number) => [401, 403, 429, 503].includes(status);

type Robots = { text: string } | { problem: "refused" | "unreachable" };
const robotsCache = new Map<string, { until: number; robots: Robots }>();

/** Bez ověřeného robots.txt stránku nestahujeme. Chybějící soubor (404) nic nezakazuje. */
async function robotsFor(origin: string): Promise<Robots> {
  const cached = robotsCache.get(origin);
  if (cached && cached.until > Date.now()) return cached.robots;
  let robots: Robots = { problem: "unreachable" };
  try {
    const page = await safeFetch(`${origin}/robots.txt`, { accept: "text/plain,*/*", maxBytes: 600_000, timeout: 5000 });
    // Místo pravidel přišla webová stránka nebo zákaz: obchod roboty zastavuje kontrolou.
    if (isRefusal(page.status) || (page.status < 300 && /^\s*</.test(page.body))) robots = { problem: "refused" };
    else if (page.status < 300) robots = { text: page.body };
    else if (page.status >= 400 && page.status < 500) robots = { text: "" };
  } catch {
    // Zůstává "unreachable".
  }
  if (robotsCache.size > 500) robotsCache.clear();
  robotsCache.set(origin, { until: Date.now() + ("text" in robots ? 3_600_000 : 60_000), robots });
  return robots;
}
/** null = stránku smíme načíst. */
async function obstacle(url: URL): Promise<LoadProblem | null> {
  const robots = await robotsFor(url.origin);
  if ("problem" in robots) return robots.problem;
  return isAllowedByRobots(robots.text, USER_AGENT, url.pathname + url.search) ? null : "robots";
}

/** Obecný adaptér pro stránku libovolného obchodu: schema.org/Product, pak Open Graph. */
export const urlProvider: ProductProvider = {
  id: "url",
  accepts: () => true,
  async load(url): Promise<LoadResult> {
    try {
      const before = await obstacle(url);
      if (before) return { ok: false, problem: before };
      const page = await safeFetch(url.href);
      // Po přesměrování jinam platí pravidla cílového webu.
      const after = page.url.origin === url.origin ? null : await obstacle(page.url);
      if (after) return { ok: false, problem: after };
      if (isRefusal(page.status)) return { ok: false, problem: "refused" };
      if (page.status !== 200) return { ok: false, problem: "unreachable" };
      const found = /html/i.test(page.type) ? parseProductPage(page.body) : null;
      if (!found) return { ok: false, problem: "noProduct" };
      return {
        ok: true,
        item: {
          key: `url-${createHash("sha256").update(page.url.href).digest("hex").slice(0, 16)}`,
          name: found.name, brand: found.brand, source: "url", url: page.url.href, loadedAt: new Date().toISOString(),
          price: found.price, foreignCurrency: found.foreignCurrency, store: hostLabel(page.url.hostname), inStock: found.inStock, amount: found.amount,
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
