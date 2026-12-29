import { parseNumber } from "./product-page";
import { normalizeText } from "./text";

/** Nabídka z partnerského feedu. Odkaz může nést provizi, rozhraní ho vždy označí jako partnerský. */
export type FeedOffer = {
  id: string;
  shop: string;
  name: string;
  brand: string | null;
  ean: string | null;
  /** V Kč včetně DPH, platná v době stažení feedu. */
  price: number | null;
  url: string;
  images: string[];
  loadedAt: string;
};

export type FeedConfig = { name: string; url: string };

/** "Obchod|https://…" oddělené středníkem nebo novým řádkem. Bez názvu se použije doména. */
export function feedConfigs(setting: string | undefined): FeedConfig[] {
  return (setting ?? "").split(/[;\n]/).flatMap((entry) => {
    const at = entry.indexOf("|");
    const url = entry.slice(at + 1).trim();
    if (!/^https:\/\//i.test(url) || !URL.canParse(url)) return [];
    return [{ name: (at < 0 ? "" : entry.slice(0, at).trim().slice(0, 60)) || new URL(url).hostname.replace(/^www\./, ""), url }];
  }).slice(0, 10);
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|lt|gt|quot|apos));/gi, (_, dec?: string, hex?: string, name?: string) => {
  if (name) return entities[name.toLowerCase()]!;
  const code = dec ? Number(dec) : Number.parseInt(hex!, 16);
  return code > 31 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : " ";
});
const plain = (s: string | undefined, max: number): string | null =>
  s?.replace(/<[^<>]{0,500}>/g, " ").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max) || null;

/** Hodnoty jedné značky v položce. Hledá se posouváním, takže čas roste jen s délkou. */
function values(item: string, tag: string, max = 1): string[] {
  const found: string[] = [];
  for (let at = 0; found.length < max;) {
    const start = item.indexOf(`<${tag}>`, at);
    const end = start < 0 ? -1 : item.indexOf(`</${tag}>`, start);
    if (end < 0) break;
    const raw = item.slice(start + tag.length + 2, end).trim();
    found.push(raw.startsWith("<![CDATA[") && raw.endsWith("]]>") ? raw.slice(9, -3) : decode(raw));
    at = end + tag.length + 3;
  }
  return found;
}

const https = (input: string | undefined): URL | null => {
  const text = input?.trim() ?? "";
  if (text.length > 2000 || !URL.canParse(text)) return null;
  const url = new URL(text);
  return url.protocol === "https:" && !url.username && !url.password ? url : null;
};
const bare = (host: string) => host.replace(/^www\./, "");
const ean = (v: string | undefined) => (/^\d{8,14}$/.test(v?.trim() ?? "") ? v!.trim().replace(/^0+/, "") : null);

const MAX_ITEMS = 50_000;
const MAX_ITEM_LENGTH = 60_000;

/**
 * Feed ve formátu Heureka. Čte jen potřebné značky, DOCTYPE ani odkazy na entity nevyhodnocuje.
 * Fotky pustí jen z domény obchodu, nebo z domén, které povolil provozovatel.
 */
export function parseProductFeed(xml: string, feed: FeedConfig, loadedAt: string, imageHosts: readonly string[] = []): FeedOffer[] {
  const offers: FeedOffer[] = [];
  const feedHost = bare(new URL(feed.url).hostname);
  for (let at = 0; offers.length < MAX_ITEMS;) {
    const start = xml.indexOf("<SHOPITEM>", at);
    const end = start < 0 ? -1 : xml.indexOf("</SHOPITEM>", start);
    if (end < 0) break;
    at = end + 11;
    if (end - start > MAX_ITEM_LENGTH) continue;
    const item = xml.slice(start, end);
    const one = (tag: string) => values(item, tag)[0];
    const name = plain(one("PRODUCTNAME") ?? one("PRODUCT"), 120);
    const url = https(one("URL"));
    if (!name || !url) continue;
    const hosts = [feedHost, bare(url.hostname), ...imageHosts];
    const images = [one("IMGURL"), ...values(item, "IMGURL_ALTERNATIVE", 10)].flatMap((v) => {
      const image = https(v);
      return image && hosts.some((h) => image.hostname === h || image.hostname.endsWith(`.${h}`)) ? [image.href] : [];
    });
    // Tečka smí být jen desetinná, takže "25.000" je nejasné a zůstane neuvedené.
    const amount = one("PRICE_VAT")?.trim() ?? "";
    const price = /^\d[\d\s]*([.,]\d{1,2})?(\s*Kč)?$/.test(amount) ? parseNumber(amount) : null;
    offers.push({
      id: plain(one("ITEM_ID"), 60) ?? url.href, shop: feed.name, name, brand: plain(one("MANUFACTURER"), 60), ean: ean(one("EAN")),
      price: price && price <= 10_000_000 ? price : null, url: url.href, images: [...new Set(images)].slice(0, 8), loadedAt,
    });
  }
  return offers;
}

/** Samé číslo se hledá jako EAN, jinak musí v názvu nebo značce začínat některé slovo každým hledaným. */
export function searchOffers(offers: readonly FeedOffer[], query: string, limit = 12): FeedOffer[] {
  const code = ean(query);
  if (code) return offers.filter((o) => o.ean === code).slice(0, limit);
  const split = (s: string) => normalizeText(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const words = split(query);
  if (words.join("").length < 2) return [];
  const found: FeedOffer[] = [];
  for (const offer of offers) {
    const own = split(`${offer.name} ${offer.brand ?? ""}`);
    if (words.every((w) => own.some((o) => o.startsWith(w)))) found.push(offer);
    if (found.length >= limit) break;
  }
  return found;
}
