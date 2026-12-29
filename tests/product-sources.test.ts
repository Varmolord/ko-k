import { afterEach, describe, expect, it, vi } from "vitest";
import { checkProduct } from "@/lib/product-check";
import { feedConfigs, parseProductFeed, searchOffers } from "@/lib/product-feed";
import { emptyProfile, type Allergen } from "@/lib/schemas";

vi.mock("server-only", () => ({}));
const { parsePrices, pricesFor } = await import("@/lib/open-prices");

const TODAY = "2026-12-29";
const CODE = "8594001240005";
const row = (over: object = {}) => ({
  product_code: CODE, price: 24.9, currency: "CZK", date: "2026-12-20", price_per: null, price_is_discounted: false, duplicate_of: null,
  location: { type: "OSM", osm_name: "Albert", osm_address_city: "Praha", website_url: null }, ...over,
});
const read = (...rows: unknown[]) => parsePrices({ items: rows }, CODE, TODAY);

describe("ceny od lidí", () => {
  it("převede cenu s obchodem, městem a datem", () => {
    expect(read(row())).toEqual([{ price: 24.9, perKg: false, discounted: false, date: "2026-12-20", store: "Albert", city: "Praha", old: false }]);
  });
  it("starší než 60 dní označí, starší než rok a budoucí vynechá", () => {
    expect(read(row({ date: "2026-10-30" }), row({ date: "2026-10-29" }), row({ date: "2025-12-29" }), row({ date: "2025-12-28" }), row({ date: "2026-12-30" })).map((p) => [p.date, p.old]))
      .toEqual([["2026-10-30", false], ["2026-10-29", true], ["2025-12-29", true]]);
  });
  it("cizí měnu, jiný výrobek, duplicity a nesmysly zahodí", () => {
    expect(read(row({ currency: "EUR" }), row({ product_code: "123" }), row({ duplicate_of: 5 }), row({ price: 0 }), row({ price: -5 }), row({ price: "Infinity" }), row({ price: null }), row({ date: "včera" }), null)).toEqual([]);
    expect(read(row(), row())).toHaveLength(1);
  });
  it("neznámý obchod a město jsou neuvedené, e-shop má doménu", () => {
    expect(read(row({ location: null }))[0]).toMatchObject({ store: null, city: null });
    expect(read(row({ location: { website_url: "https://www.kosik.cz/x" } }))[0]).toMatchObject({ store: "kosik.cz", city: null });
  });
  it("z názvu obchodu odstraní znaky obracející text a ořízne ho", () => {
    expect(read(row({ location: { osm_name: `A\u202Eb\u0000 ${"x".repeat(100)}`, osm_address_city: "  " } }))[0]).toMatchObject({ store: expect.stringMatching(/^A b x{1,56}$/), city: null });
  });
  it("cena za kilogram a akce mají příznak, seřadí se od nejnovější a je jich nejvýš pět", () => {
    expect(read(row({ price_per: "KILOGRAM", price_is_discounted: true, price: "99.90" }))[0]).toMatchObject({ price: 99.9, perKg: true, discounted: true });
    const many = read(...[1, 2, 3, 4, 5, 6, 7].map((d) => row({ date: `2026-12-0${d}` })));
    expect(many.map((p) => p.date)).toEqual(["2026-12-07", "2026-12-06", "2026-12-05", "2026-12-04", "2026-12-03"]);
  });
  it("výpadek je null, ne prázdný seznam", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));
    expect(await pricesFor(CODE)).toBeNull();
    vi.stubGlobal("fetch", async () => Response.json({ items: [] }));
    expect(await pricesFor(CODE)).toEqual([]);
    vi.unstubAllGlobals();
  });
});

const feed = { name: "Obchod", url: "https://www.obchod.cz/feed.xml" };
const AT = "2026-12-29T10:00:00.000Z";
const parse = (xml: string, hosts?: string[]) => parseProductFeed(xml, feed, AT, hosts);
const item = (inner: string) => `<SHOPITEM><PRODUCTNAME>Sluchátka</PRODUCTNAME><URL>https://www.obchod.cz/p/1</URL>${inner}</SHOPITEM>`;

describe("produktový feed", () => {
  it("nastavení bere jen https a název je nepovinný", () => {
    expect(feedConfigs("Můj obchod|https://a.cz/f.xml?a=1|2; https://www.b.cz/f.xml\nC|http://c.cz/f.xml;D|file:///etc/passwd;;")).toEqual([
      { name: "Můj obchod", url: "https://a.cz/f.xml?a=1|2" }, { name: "b.cz", url: "https://www.b.cz/f.xml" },
    ]);
    expect(feedConfigs(undefined)).toEqual([]);
    expect(feedConfigs("")).toEqual([]);
  });
  it("přečte položku včetně CDATA, entit a dalších fotek", () => {
    expect(parse(`<?xml version="1.0"?><SHOP><SHOPITEM><ITEM_ID>A1</ITEM_ID><PRODUCTNAME><![CDATA[Káva <b>Ranní</b> & spol 250 g]]></PRODUCTNAME>
      <URL>https://www.obchod.cz/p?a=1&amp;b=2</URL><IMGURL>https://cdn.obchod.cz/1.jpg</IMGURL><IMGURL_ALTERNATIVE>https://www.obchod.cz/2.jpg</IMGURL_ALTERNATIVE>
      <IMGURL_ALTERNATIVE>https://www.obchod.cz/3.jpg</IMGURL_ALTERNATIVE><PRICE_VAT>1 249,50</PRICE_VAT><EAN>8594001240005</EAN><MANUFACTURER>Pra&#382;&#x00ed;rna</MANUFACTURER></SHOPITEM></SHOP>`)).toEqual([{
      id: "A1", shop: "Obchod", name: "Káva Ranní & spol 250 g", brand: "Pražírna", ean: CODE, price: 1249.5, url: "https://www.obchod.cz/p?a=1&b=2",
      images: ["https://cdn.obchod.cz/1.jpg", "https://www.obchod.cz/2.jpg", "https://www.obchod.cz/3.jpg"], loadedAt: AT,
    }]);
  });
  it.each([["25000", 25000], ["25 000", 25000], ["25000,50", 25000.5], ["25000.50", 25000.5], ["25.000", null], ["zdarma", null], ["0", null], ["-5", null], ["99 EUR", null], ["", null]])(
    "cena %s", (text, price) => expect(parse(item(`<PRICE_VAT>${text}</PRICE_VAT>`))[0]!.price).toBe(price));
  it("fotky jen přes https z domény obchodu, nebo z povolené domény", () => {
    const xml = item(["http://www.obchod.cz/1.jpg", "https://evilobchod.cz/1.jpg", "https://obchod.cz.evil.example/1.jpg", "javascript:alert(1)", "https://cdn.jinde.net/1.jpg"].map((u) => `<IMGURL_ALTERNATIVE>${u}</IMGURL_ALTERNATIVE>`).join(""));
    expect(parse(xml)[0]!.images).toEqual([]);
    expect(parse(xml, ["jinde.net"])[0]!.images).toEqual(["https://cdn.jinde.net/1.jpg"]);
  });
  it("odkaz musí být https, poškozené a obří položky přeskočí", () => {
    const bad = "<SHOPITEM><PRODUCTNAME>X</PRODUCTNAME><URL>javascript:alert(1)</URL></SHOPITEM>";
    expect(parse(`${bad}<SHOPITEM><URL>https://a.cz</URL></SHOPITEM>${item(`<DESCRIPTION>${"x".repeat(70_000)}</DESCRIPTION>`)}${item("<EAN>abc</EAN>")}<SHOPITEM><PRODUCTNAME>`)).toMatchObject([{ name: "Sluchátka", ean: null }]);
  });
  it("vlastní entity z DOCTYPE nevyhodnotí", () => {
    expect(parse(`<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]>${item("<MANUFACTURER>&a;</MANUFACTURER>")}`)[0]!.brand).toBe("&a;");
  });
  it("nepřátelský vstup nezdrží", () => {
    const start = performance.now();
    parse("<SHOPITEM>".repeat(200_000));
    parse(item("<IMGURL_ALTERNATIVE>".repeat(2500) + "<".repeat(5000)).repeat(50));
    expect(performance.now() - start).toBeLessThan(1500);
  });
  it("hledá podle začátků slov i podle EAN", () => {
    const offers = parse(`${item("<MANUFACTURER>Zvuk</MANUFACTURER>")}<SHOPITEM><PRODUCTNAME>Čaj zelený</PRODUCTNAME><URL>https://www.obchod.cz/p/2</URL><EAN>0012345678905</EAN></SHOPITEM>`);
    expect(searchOffers(offers, "sluch zvuk").map((o) => o.name)).toEqual(["Sluchátka"]);
    expect(searchOffers(offers, "chatka")).toEqual([]);
    expect(searchOffers(offers, "caj").map((o) => o.name)).toEqual(["Čaj zelený"]);
    expect(searchOffers(offers, "12345678905").map((o) => o.name)).toEqual(["Čaj zelený"]);
    expect(searchOffers(offers, "  ")).toEqual([]);
  });
});

describe("vypnuté a spadlé adaptéry", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
    vi.doUnmock("@/lib/safe-fetch");
  });
  it("bez nastavení feed nic nestahuje a nic nepředstírá", async () => {
    const safeFetch = vi.fn();
    vi.doMock("@/lib/safe-fetch", () => ({ safeFetch }));
    const { feedsEnabled, findOffers } = await import("@/lib/providers/product-feed");
    expect(feedsEnabled()).toBe(false);
    expect(await findOffers("sluchátka")).toEqual([]);
    expect(safeFetch).not.toHaveBeenCalled();
  });
  it("stáhne feed jednou, označí partnerský odkaz a adresu při chybě nevypíše", async () => {
    vi.stubEnv("PRODUCT_FEEDS", "Obchod|https://www.obchod.cz/f.xml?token=tajne;Rozbitý|https://www.jiny.cz/f.xml?token=tajne");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    log.mockClear();
    const safeFetch = vi.fn(async (url: string) => {
      if (url.includes("jiny")) throw new Error("timeout");
      return { status: 200, url: new URL(url), type: "text/xml", body: item("<PRICE_VAT>499</PRICE_VAT>") };
    });
    vi.doMock("@/lib/safe-fetch", () => ({ safeFetch }));
    const { findOffers, productFeedProvider } = await import("@/lib/providers/product-feed");
    const [offers, items] = await Promise.all([findOffers("sluchátka"), productFeedProvider.search!("sluchátka")]);
    await findOffers("sluchátka");
    expect(offers).toMatchObject([{ shop: "Obchod", price: 499 }]);
    expect(items).toMatchObject([{ source: "url", store: "Obchod", partner: true, price: 499, allergens: null }]);
    expect(safeFetch).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(log.mock.calls)).not.toContain("tajne");
  });
  it("když nic nenajdeme a databáze mlčí, netvrdíme, že produkt neexistuje", async () => {
    vi.stubEnv("PRODUCT_FEEDS", "Obchod|https://www.obchod.cz/f.xml");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    vi.doMock("@/lib/providers/url", () => ({ urlProvider: { id: "url" } }));
    vi.doMock("@/lib/safe-fetch", () => ({ parsePublicUrl: (u: string) => new URL(u), safeFetch: async (url: string) => ({ status: 200, url: new URL(url), type: "text/xml", body: item("") }) }));
    const { searchByName } = await import("@/lib/providers");
    expect(await searchByName("skyr")).toBeNull();
    expect(await searchByName("sluchátka")).toHaveLength(1);
    vi.doUnmock("@/lib/providers/url");
  });
});

describe("kontrola proti profilu", () => {
  const p = (over: object = {}) => ({ name: "Tyčinka", ingredients: null, allergens: null, traces: [] as Allergen[], ...over });
  const user = (allergies: Allergen[], dislikes: typeof emptyProfile.dislikes = []) => ({
    health: { allergies, diets: ["vegan" as const], consentVersion: "1", consentedAt: "2026-01-01T00:00:00Z" }, profile: { ...emptyProfile, dislikes },
  });
  it("počítá alergeny, stopy i název", () => {
    expect(checkProduct(p({ traces: ["nuts"] }), user(["nuts"])).allergens).toEqual(["nuts"]);
    expect(checkProduct(p({ name: "Mléčný dezert" }), user(["milk"]))).toMatchObject({ allergens: ["milk"], diets: ["vegan"] });
    expect(checkProduct(p({ name: "Mléčný dezert" }), { health: null, profile: emptyProfile })).toMatchObject({ allergens: [], diets: [] });
  });
  it("nechtěnou surovinu pozná ve složení jen jako celé slovo", () => {
    const dislikes = [{ label: "Cibule", kind: "ingredient" as const, ingredient: "onion", never: true }];
    expect(checkProduct(p({ ingredients: "voda, cibule, sůl" }), user([], dislikes))).toMatchObject({ disliked: ["Cibule"], never: true });
    expect(checkProduct(p({ ingredients: "voda, cibulenka" }), user([], dislikes)).disliked).toEqual([]);
  });
});
