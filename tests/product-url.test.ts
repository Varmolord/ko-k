import http from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseAmount, parseMonths, parseNumber, parseProductPage } from "@/lib/product-page";
import { isAllowedByRobots } from "@/lib/robots";
import { createSafeFetch, isPublicAddress, parsePublicUrl, safeFetch } from "@/lib/safe-fetch";

describe("SSRF", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fc00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "ff02::1", "nesmysl",
  ])("%s není veřejná adresa", (ip) => expect(isPublicAddress(ip)).toBe(false));
  it.each(["8.8.8.8", "172.32.0.1", "77.75.77.222", "2a00:1450:4014:80e::200e"])("%s je veřejná", (ip) => expect(isPublicAddress(ip)).toBe(true));

  it.each([
    "file:///etc/passwd", "ftp://example.com", "javascript:alert(1)", "gopher://example.com", "nesmysl",
    "http://localhost/", "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://0177.0.0.1/", "http://[::1]/", "http://[::ffff:7f00:1]/",
    "http://169.254.169.254/latest/meta-data", "http://intranet/", "http://db.internal/", "http://printer.local", "http://example.com:8080/", "http://example.com:22/",
    "http://user:pass@example.com/",
  ])("odmítne %s", (url) => expect(() => parsePublicUrl(url)).toThrow());
  it("běžnou adresu pustí a zahodí kotvu", () => expect(parsePublicUrl("https://www.example.com/a?b=1#c").href).toBe("https://www.example.com/a?b=1"));
  it("odmítne doménu, která míří na místní adresu", async () => {
    await expect(createSafeFetch({ parse: (u) => new URL(u), allowed: isPublicAddress })("http://localhost/")).rejects.toMatchObject({ problem: "blocked" });
  });
  it("výchozí nastavení místní server nepustí", async () => {
    await expect(safeFetch("http://127.0.0.1/")).rejects.toMatchObject({ problem: "blocked" });
  });
});

describe("stahování", () => {
  let base = "";
  const server = http.createServer((req, res) => {
    if (req.url === "/loop") return res.writeHead(302, { location: "/loop" }).end();
    if (req.url === "/evil") return res.writeHead(302, { location: "http://169.254.169.254/latest" }).end();
    if (req.url === "/ok-redirect") return res.writeHead(301, { location: "/ok" }).end();
    if (req.url === "/bomb") return res.writeHead(200, { "content-encoding": "gzip" }).end(gzipSync(Buffer.alloc(5_000_000)));
    if (req.url === "/slow") return void res.writeHead(200).write("x");
    if (req.url === "/win") return res.writeHead(200, { "content-type": "text/html; charset=windows-1250" }).end(Buffer.from([0xe8, 0x61, 0x6a]));
    res.writeHead(200, { "content-type": "text/html" }).end(`UA:${req.headers["user-agent"]}`);
  });
  beforeAll(async () => {
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });
  // Místní server je povolený jen tady, cizí cíl přesměrování prochází skutečnou kontrolou.
  const local = createSafeFetch({ parse: (u) => (u.startsWith(base) ? new URL(u) : parsePublicUrl(u)), allowed: () => true });

  it("následuje přesměrování a představí se", async () => {
    const page = await local(`${base}/ok-redirect`);
    expect(page).toMatchObject({ status: 200, body: expect.stringContaining("KosikBot") });
    expect(page.url.pathname).toBe("/ok");
  });
  it("přesměrování do vnitřní sítě zastaví", () => expect(local(`${base}/evil`)).rejects.toMatchObject({ problem: "blocked" }));
  it("nekonečné přesměrování ukončí", () => expect(local(`${base}/loop`)).rejects.toMatchObject({ problem: "failed" }));
  it("hlídá velikost po rozbalení", () => expect(local(`${base}/bomb`)).rejects.toMatchObject({ problem: "tooLarge" }));
  it("hlídá čas", () => expect(local(`${base}/slow`, { timeout: 200 })).rejects.toMatchObject({ problem: "timeout" }));
  it("přečte starší české kódování", async () => expect((await local(`${base}/win`)).body).toBe("čaj"));
});

describe("robots.txt", () => {
  const robots = "User-agent: *\nDisallow: /kosik\nDisallow: /*?sort=\nAllow: /kosik/napoveda\n\nUser-agent: KosikBot\nUser-agent: Jiny\nDisallow: /tajne$\n";
  it("řídí se nejdelším pravidlem", () => {
    expect(isAllowedByRobots(robots, "Neznamy", "/kosik/1")).toBe(false);
    expect(isAllowedByRobots(robots, "Neznamy", "/kosik/napoveda")).toBe(true);
    expect(isAllowedByRobots(robots, "Neznamy", "/zbozi?sort=cena")).toBe(false);
    expect(isAllowedByRobots(robots, "Neznamy", "/zbozi")).toBe(true);
  });
  it("vlastní skupina má přednost před hvězdičkou", () => {
    expect(isAllowedByRobots(robots, "KosikBot/0.4", "/kosik/1")).toBe(true);
    expect(isAllowedByRobots(robots, "KosikBot/0.4", "/tajne")).toBe(false);
    expect(isAllowedByRobots(robots, "KosikBot/0.4", "/tajne/x")).toBe(true);
  });
  it("prázdný Disallow nic nezakazuje, lomítko zakazuje vše", () => {
    expect(isAllowedByRobots("User-agent: *\nDisallow:", "KosikBot", "/a")).toBe(true);
    expect(isAllowedByRobots("User-agent: *\nDisallow: /", "KosikBot", "/a")).toBe(false);
    expect(isAllowedByRobots("", "KosikBot", "/a")).toBe(true);
  });
});

const ld = (data: unknown) => `<html><script type="application/ld+json">${JSON.stringify(data)}</script></html>`;

describe("čtení stránky produktu", () => {
  it("přečte schema.org včetně grafu, hodnocení a záruky", () => {
    expect(parseProductPage(ld({ "@context": "https://schema.org", "@graph": [{ "@type": "WebPage" }, {
      "@type": "Product", name: "Mléko &amp; med 6× 1,5 l", brand: { "@type": "Brand", name: "Test" },
      aggregateRating: { ratingValue: "4,5", reviewCount: 12 },
      offers: { "@type": "Offer", price: "1 290,50", priceCurrency: "CZK", availability: "https://schema.org/OutOfStock", hasWarrantyPromise: { durationOfWarranty: { value: 2, unitCode: "ANN" } } },
      additionalProperty: [{ name: "Výdrž baterie", value: "až 30 hodin" }, { name: "Barva", value: "modrá" }, { name: "Prázdné", value: "" }],
    }] }))).toEqual({
      name: "Mléko & med 6× 1,5 l", brand: "Test", price: 1290.5, foreignCurrency: null, inStock: false, amount: { value: 9000, unit: "ml" },
      quality: 90, ratingCount: 12, warranty: 24, durability: { value: 30, unit: "hours" }, extra: [{ name: "Výdrž baterie", value: "až 30 hodin" }, { name: "Barva", value: "modrá" }],
    });
  });
  it("cizí měnu nepřepočítává a hodnocení bez smyslu zahodí", () => {
    expect(parseProductPage(ld({ "@type": "Product", name: "X", aggregateRating: { ratingValue: 0 }, offers: [{ price: 10, priceCurrency: "EUR" }] })))
      .toMatchObject({ price: null, foreignCurrency: "EUR", quality: null });
  });
  it("umí souhrnnou nabídku a poškozený blok přeskočí", () => {
    const html = `<script type="application/ld+json">{rozbité</script>${ld({ "@type": ["Product"], name: "Y", offers: { "@type": "AggregateOffer", lowPrice: 99, priceCurrency: "CZK" } })}`;
    expect(parseProductPage(html)).toMatchObject({ name: "Y", price: 99, inStock: null });
  });
  it("jako zálohu použije Open Graph", () => {
    expect(parseProductPage(`<meta property="og:title" content="Káva 250 g"><meta content='199' property='product:price:amount'><meta property="product:price:currency" content="CZK">`))
      .toMatchObject({ name: "Káva 250 g", price: 199, amount: { value: 250, unit: "g" } });
    expect(parseProductPage(`<meta property="og:title" content="Článek"><meta property="og:type" content="article">`)).toBeNull();
  });
  it("z názvu odstraní značky HTML", () => {
    expect(parseProductPage(ld({ "@type": "Product", name: "<b>A</b><img src=x onerror=alert(1)>" }))?.name).toBe("A");
  });
  it("čte čísla, množství a záruku", () => {
    expect([parseNumber("1.290,50"), parseNumber("1,290.50"), parseNumber("24.90"), parseNumber("249 Kč"), parseNumber("od 5"), parseNumber("")]).toEqual([1290.5, 1290.5, 24.9, 249, null, null]);
    expect([parseAmount("Rohlík"), parseAmount("0,5 kg"), parseAmount("33cl"), parseAmount("5 lůžek"), parseAmount("2 gb")]).toEqual([null, { value: 500, unit: "g" }, { value: 330, unit: "ml" }, null, null]);
    expect([parseMonths("2 roky"), parseMonths("24 měsíců"), parseMonths("P3Y"), parseMonths("ano")]).toEqual([24, 24, 36, null]);
  });
});
