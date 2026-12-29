import { asciiLower, cut, openTags, replaceTags } from "./html";
import { materialsIn } from "./materials";
import type { Amount } from "./schemas";

export type PageProduct = {
  name: string;
  brand: string | null;
  /** Cena v Kč. Jiné měny nepřepočítáváme. */
  price: number | null;
  foreignCurrency: string | null;
  inStock: boolean | null;
  amount: Amount | null;
  /** Hodnocení zákazníků přepočtené na 0–100. */
  quality: number | null;
  ratingCount: number | null;
  /** V měsících. */
  warranty: number | null;
  durability: { value: number; unit: "hours" | "days" | "years" } | null;
  /** Další parametry tak, jak je uvádí obchod. */
  extra: { name: string; value: string }[];
};

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const first = (v: unknown): unknown => list(v)[0];

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,6}));/gi, (all, dec: string, hex: string, name: string) => {
    if (name) return entities[name.toLowerCase()] ?? all;
    const code = dec ? Number(dec) : Number.parseInt(hex, 16);
    return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
  });
}
const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  return replaceTags(decode(String(v).slice(0, 5000)), " ", 500).replace(/\s+/g, " ").trim().slice(0, max) || null;
};

/** "1 290,50", "1.290,50", 1290.5 → 1290.5. Nečitelná hodnota zůstává neuvedená. */
export function parseNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  let s = v.replace(/[\s\u00a0\u202f]/g, "").replace(/(Kč|CZK|,-)$/i, "");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  s = s.replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** Velikost balení napsaná v názvu, například "6× 1,5 l" nebo "500 g". */
export function parseAmount(text: string): Amount | null {
  const match = /(?:(\d{1,3})\s*[x×]\s*)?(\d{1,5}(?:[.,]\d{1,3})?)\s*(kg|g|ml|cl|dl|l)(?![\p{L}\d])/iu.exec(text);
  if (!match) return null;
  const unit = match[3]!.toLowerCase();
  const factor = { kg: 1000, g: 1, l: 1000, dl: 100, cl: 10, ml: 1 }[unit]!;
  const value = Number(match[1] ?? 1) * Number(match[2]!.replace(",", ".")) * factor;
  return value > 0 ? { value: Math.round(value * 1000) / 1000, unit: unit.endsWith("g") ? "g" : "ml" } : null;
}

/** "2 roky", "24 měsíců", "P2Y" → měsíce. */
export function parseMonths(text: string): number | null {
  const iso = /^P(\d{1,2})(Y|M)$/.exec(text.trim());
  if (iso) return Number(iso[1]) * (iso[2] === "Y" ? 12 : 1);
  const match = /(\d{1,3})\s*(měs|mes|month|rok|roky|let|year)/i.exec(text);
  return match ? Number(match[1]) * (/^m/i.test(match[2]!) ? 1 : 12) : null;
}

/** "30 hodin", "až 5 let" → výdrž s jednotkou. */
export function parseDuration(text: string): { value: number; unit: "hours" | "days" | "years" } | null {
  const match = /(\d{1,5}(?:[.,]\d)?)\s*(hod|h\b|hours?|dn[iíů]|den|days?|rok|let\b|years?)/iu.exec(text);
  if (!match) return null;
  const value = Number(match[1]!.replace(",", "."));
  return value > 0 ? { value, unit: /^h/i.test(match[2]!) ? "hours" : /^d/i.test(match[2]!) ? "days" : "years" } : null;
}

function* walk(node: unknown, depth = 0): Generator<Json> {
  if (depth > 6) return;
  for (const item of list(node)) {
    if (!isObject(item)) continue;
    yield item;
    for (const key of ["@graph", "mainEntity", "hasVariant", "itemListElement", "item"]) yield* walk(item[key], depth + 1);
  }
}
const isType = (node: Json, ...types: string[]) =>
  list(node["@type"]).some((t) => typeof t === "string" && types.includes(t.replace(/^https?:\/\/schema\.org\//, "")));

function readOffer(product: Json): { price: number | null; currency: string | null; offer: Json | null } {
  for (const offer of list(product.offers).filter(isObject)) {
    const nested = first(offer.offers);
    const spec = first(offer.priceSpecification);
    for (const source of [offer, spec, nested].filter(isObject)) {
      const price = parseNumber(source.price ?? source.lowPrice);
      if (price !== null && price > 0) {
        return { price, currency: clean(source.priceCurrency ?? offer.priceCurrency, 3)?.toUpperCase() ?? null, offer };
      }
    }
  }
  return { price: null, currency: null, offer: null };
}

/** Jen jednoznačné stavy, předobjednávka a podobné zůstávají neuvedené. */
function readStock(value: unknown): boolean | null {
  const state = clean(value, 80)?.replace(/^.*\//, "").replace(/\s/g, "").toLowerCase();
  if (state === undefined) return null;
  if (["instock", "limitedavailability", "onlineonly"].includes(state)) return true;
  return ["outofstock", "soldout", "discontinued", "oos"].includes(state) ? false : null;
}

function fromJsonLd(html: string): PageProduct | null {
  const nodes: Json[] = [];
  for (const { head, body } of cut(html, ["script"]).inside) {
    if (!/type\s*=\s*["']?application\/ld\+json/.test(head)) continue;
    try {
      for (const node of walk(JSON.parse(body.trim().replace(/^<!--|-->$/g, "").replace(/[\u0000-\u001f]+/g, " ")))) nodes.push(node);
    } catch {
      // Poškozený blok přeskočíme, na stránce jich bývá víc.
    }
  }
  const products = nodes.filter((n) => isType(n, "Product", "ProductGroup", "IndividualProduct", "ProductModel") && clean(n.name, 120));
  const product = products.find((p) => readOffer(p).price !== null) ?? products[0];
  if (!product) return null;

  const name = clean(product.name, 120)!;
  const { price, currency, offer } = readOffer(product);
  const rating = first(product.aggregateRating);
  const ratingValue = isObject(rating) ? parseNumber(rating.ratingValue) : null;
  const best = isObject(rating) ? (parseNumber(rating.bestRating) ?? 5) : 5;
  const brand = first(product.brand);
  const extra = list(product.additionalProperty).filter(isObject).flatMap((p) => {
    const label = clean(p.name, 40);
    const value = clean(first(p.value), 80);
    const unit = clean(p.unitText, 12);
    return label && value ? [{ name: label, value: unit ? `${value} ${unit}` : value }] : [];
  }).slice(0, 40);

  // Materiál mívá vlastní pole, jinak o něm mluví popis. Bereme z něj jen větu s materiálem.
  const material = list(product.material).map((m) => clean(isObject(m) ? m.name : m, 100)).filter(Boolean).join(", ").slice(0, 100);
  if (material) extra.unshift({ name: "Materiál", value: material });
  else if (!extra.some((e) => /materi/i.test(e.name))) {
    const { has, claims } = materialsIn(clean(product.description, 5000) ?? "");
    const said = (clean(product.description, 5000) ?? "").split(/(?<=[.!?;])\s+/).filter((s) => { const m = materialsIn(s); return m.has.length + m.claims.length > 0; }).join(" ");
    if (has.length + claims.length && said) extra.unshift({ name: "Materiál podle popisu", value: said.slice(0, 100) });
  }

  const promise = first(offer?.hasWarrantyPromise ?? offer?.warranty ?? product.hasWarrantyPromise);
  const duration = isObject(promise) ? first(promise.durationOfWarranty) : null;
  let warranty: number | null = null;
  if (isObject(duration)) {
    const n = parseNumber(duration.value);
    const code = clean(duration.unitCode, 5);
    if (n !== null && (code === "ANN" || code === "MON")) warranty = code === "ANN" ? n * 12 : n;
  } else if (typeof duration === "string") warranty = parseMonths(duration);
  const warrantyRow = extra.find((e) => /^(záruka|zaruka|warranty)/i.test(e.name));
  warranty ??= warrantyRow ? parseMonths(warrantyRow.value) : null;

  const enduranceRow = extra.find((e) => /výdrž|battery life/i.test(e.name));

  return {
    name,
    durability: enduranceRow ? parseDuration(enduranceRow.value) : null,
    brand: clean(isObject(brand) ? brand.name : brand, 60),
    price: currency === "CZK" ? price : null,
    foreignCurrency: price !== null && currency !== "CZK" ? (currency ?? "?") : null,
    inStock: readStock(offer?.availability),
    amount: parseAmount(clean(product.size, 40) ?? "") ?? parseAmount(name),
    quality: ratingValue !== null && ratingValue > 0 && best > 0 && ratingValue <= best ? Math.round((ratingValue / best) * 100) : null,
    ratingCount: isObject(rating) ? parseNumber(rating.ratingCount ?? rating.reviewCount) : null,
    warranty: warranty !== null && warranty > 0 && warranty <= 600 ? warranty : null,
    extra,
  };
}

function fromOpenGraph(html: string): PageProduct | null {
  const meta = new Map<string, string>();
  for (const { start, end } of openTags(asciiLower(html), ["meta"])) {
    if (end - start > 2000) continue;
    const tag = html.slice(start, end);
    const key = /\b(?:property|name|itemprop)\s*=\s*["']([^"']{1,60})["']/i.exec(tag)?.[1]?.toLowerCase();
    const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (key && content && !meta.has(key)) meta.set(key, content[1] ?? content[2] ?? "");
  }
  const name = clean(meta.get("og:title"), 120);
  const price = parseNumber(meta.get("product:price:amount") ?? meta.get("og:price:amount"));
  // Bez ceny ani typu "product" nejde poznat, jestli je na stránce vůbec výrobek.
  if (!name || (price === null && !/product/i.test(meta.get("og:type") ?? ""))) return null;
  const currency = clean(meta.get("product:price:currency") ?? meta.get("og:price:currency"), 3)?.toUpperCase() ?? null;
  return {
    name, brand: clean(meta.get("product:brand"), 60),
    price: currency === "CZK" ? price : null,
    foreignCurrency: price !== null && currency !== "CZK" ? (currency ?? "?") : null,
    inStock: readStock(meta.get("product:availability") ?? meta.get("og:availability")),
    amount: parseAmount(name), quality: null, ratingCount: null, warranty: null, durability: null, extra: [],
  };
}

/** Nejdřív schema.org, pak Open Graph. Nic se nedomýšlí z textu stránky. */
export function parseProductPage(html: string): PageProduct | null {
  return fromJsonLd(html) ?? fromOpenGraph(html);
}
