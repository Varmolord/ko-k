import "server-only";
import { createHash } from "node:crypto";
import { emptyItem } from "../compare-item";
import { feedConfigs, parseProductFeed, searchOffers, type FeedConfig, type FeedOffer } from "../product-feed";
import { parseAmount } from "../product-page";
import { safeFetch } from "../safe-fetch";
import type { Candidate, ProductProvider } from "./types";

const MAX_BYTES = 25_000_000;
const REFRESH = 6 * 3_600_000;
/** Starší ceny už neukazujeme, ani když se feed nedaří obnovit. */
const EXPIRES = 24 * 3_600_000;
const RETRY = 5 * 60_000;

type Cached = { at: number; retryAt: number; offers: FeedOffer[] | null };
const cache = new Map<string, Cached>();
const running = new Map<string, Promise<FeedOffer[] | null>>();

async function download(feed: FeedConfig): Promise<FeedOffer[] | null> {
  const now = Date.now();
  try {
    const page = await safeFetch(feed.url, { accept: "application/xml,text/xml", maxBytes: MAX_BYTES, timeout: 20_000 });
    if (page.status !== 200 || page.url.protocol !== "https:") throw new Error(String(page.status));
    const hosts = (process.env.PRODUCT_IMAGE_HOSTS ?? "").split(/[\s,;]+/).filter((h) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h));
    const offers = parseProductFeed(page.body, feed, new Date(now).toISOString(), hosts);
    cache.set(feed.url, { at: now, retryAt: now + REFRESH, offers });
    return offers;
  } catch (error) {
    // Adresa feedu bývá tajná, do záznamů patří jen název obchodu.
    console.error(`Feed ${feed.name} se nepodařilo načíst:`, error instanceof Error ? error.message : "chyba");
    const old = cache.get(feed.url);
    const offers = old?.offers && now - old.at < EXPIRES ? old.offers : null;
    cache.set(feed.url, { at: old?.at ?? 0, retryAt: now + RETRY, offers });
    return offers;
  } finally {
    running.delete(feed.url);
  }
}

function load(feed: FeedConfig): Promise<FeedOffer[] | null> {
  const cached = cache.get(feed.url);
  if (cached && cached.retryAt > Date.now()) return Promise.resolve(cached.offers);
  const current = running.get(feed.url) ?? download(feed);
  running.set(feed.url, current);
  return current;
}

export const feedsEnabled = () => feedConfigs(process.env.PRODUCT_FEEDS).length > 0;

/** Nabídky podle názvu nebo EAN. Bez nastavených feedů prázdné pole, null = žádný feed neodpověděl. */
export async function findOffers(query: string): Promise<FeedOffer[] | null> {
  const feeds = feedConfigs(process.env.PRODUCT_FEEDS);
  const loaded = await Promise.all(feeds.map(load));
  if (feeds.length && loaded.every((o) => o === null)) return null;
  return loaded.flatMap((offers) => searchOffers(offers ?? [], query, 8)).slice(0, 24);
}

const toItem = (o: FeedOffer): Candidate => ({
  ...emptyItem(`feed-${createHash("sha256").update(`${o.shop}\n${o.id}`).digest("hex").slice(0, 16)}`, o.name, o.loadedAt),
  source: "url", url: o.url, brand: o.brand, price: o.price, store: o.shop, amount: parseAmount(o.name),
  image: o.images[0] ?? null, partner: true,
});

export const productFeedProvider: ProductProvider = {
  id: "product-feed",
  search: async (query) => (await findOffers(query))?.map(toItem) ?? null,
};
