import http from "node:http";
import type { AddressInfo } from "node:net";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const context = vi.hoisted(() => ({ headers: new Headers(), session: null as unknown, client: null as unknown, saved: [] as unknown[] }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (run: unknown) => run }));
vi.mock("next/headers", () => ({ headers: async () => context.headers, cookies: async () => ({ getAll: () => [] }) }));
vi.mock("next/server", async (load) => ({ ...(await load<object>()), after: () => {} }));
vi.mock("@/lib/supabase/server", () => ({ getSession: async () => context.session, createClient: async () => context.client }));
vi.mock("@/lib/list-server", () => ({
  announce: () => {}, syncOwn: async (_: unknown, changes: unknown) => (context.saved.push(changes), { items: [], channel: null }), syncShared: async () => null,
}));

const { clientIp } = await import("@/lib/client-ip");
const { serverSlot, withinRate } = await import("@/lib/rate-limit");
const { contentSecurityPolicy } = await import("@/lib/csp");
const { cut, openTags, replaceTags } = await import("@/lib/html");
const { parseProductPage } = await import("@/lib/product-page");
const { pageText, parseRecipePage } = await import("@/lib/recipe-page");
const { unsupportedLinks } = await import("@/lib/explain");
const { isSecretKey } = await import("@/lib/supabase/config");
const { compareItemSchema, couponSchema, readItems } = await import("@/lib/schemas");
const { createSafeFetch, isPublicAddress, parsePublicUrl } = await import("@/lib/safe-fetch");
const { parseProductFeed } = await import("@/lib/product-feed");
const { searchProducts, productByCode } = await import("@/lib/open-food-facts");
const { POST } = await import("@/app/api/seznam/route");
const { GET: callback } = await import("@/app/auth/callback/route");

const from = (values: Record<string, string>) => new Headers(values);

describe("adresa pro limity", () => {
  it("podvržený začátek x-forwarded-for nic nezmění", () => {
    expect(clientIp(from({ "x-forwarded-for": "1.1.1.1, 8.8.8.8" }), false)).toBe("8.8.8.8");
    expect(clientIp(from({ "x-forwarded-for": "2.2.2.2, 8.8.8.8" }), false)).toBe("8.8.8.8");
  });
  it("na Vercelu bere jen hlavičku, kterou Vercel přepisuje, jinde jí nevěří", () => {
    const headers = from({ "x-forwarded-for": "1.1.1.1", "x-vercel-forwarded-for": "8.8.8.8" });
    expect(clientIp(headers, true)).toBe("8.8.8.8");
    expect(clientIp(headers, false)).toBe("1.1.1.1");
    expect(clientIp(from({ "x-forwarded-for": "1.1.1.1" }), true)).toBe("unknown");
  });
  it("celý blok IPv6 jedné domácnosti počítá jako jednu adresu", () => {
    const ip = (value: string) => clientIp(from({ "x-forwarded-for": value }), false);
    expect(ip("2a00:1028:83a0:1e2::1")).toBe(ip("2a00:1028:83a0:1e2:ffff:1:2:3"));
    expect(ip("2a00:1028:83a0:1e2::1")).not.toBe(ip("2a00:1028:83a0:1e3::1"));
    expect(ip("::ffff:8.8.8.8")).toBe("8.8.8.8");
    expect(ip("nesmysl")).toBe("unknown");
  });
});

describe("brzda akcí", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  it("pustí jen daný počet za minutu, pro každou akci a adresu zvlášť", async () => {
    context.headers = from({ "x-forwarded-for": "9.9.9.1" });
    const got = [];
    for (let i = 0; i < 4; i++) got.push(await withinRate("test", 3));
    expect(got).toEqual([true, true, true, false]);
    expect(await withinRate("jina", 3)).toBe(true);
    vi.advanceTimersByTime(60_001);
    expect(await withinRate("test", 3)).toBe(true);
  });
  it("zahlcení tisíci adresami nesmaže limit tomu, kdo ho právě čerpá", async () => {
    expect(serverSlot("hlidany", 2)).toBe(true);
    for (let i = 0; i < 12_000; i++) {
      serverSlot(`cizi${i}`, 1);
      if (i === 4000) expect(serverSlot("hlidany", 2)).toBe(true);
      if (i === 8000) expect(serverSlot("hlidany", 2)).toBe(false);
    }
  });
  it("Open Food Facts dostane nejvýš 10 hledání a 15 čtení za minutu z celého serveru", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let asked = 0;
    vi.stubGlobal("fetch", async () => (asked++, Response.json({ hits: [], product: { product_name: "X" } })));
    const search = await Promise.all(Array.from({ length: 14 }, (_, i) => searchProducts(`mléko ${i}`)));
    expect([asked, search.filter((r) => r === null).length]).toEqual([10, 4]);
    asked = 0;
    const read = await Promise.all(Array.from({ length: 18 }, (_, i) => productByCode(`85940000000${10 + i}`)));
    expect([asked, read.filter((r) => r === null).length]).toEqual([15, 3]);
    vi.advanceTimersByTime(60_001);
    expect(await searchProducts("mléko")).toEqual([]);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});

describe("SSRF navíc", () => {
  it.each([
    "http://localhost./", "http://127.0.0.1./", "http://db.internal./", "http://127.1/", "http://[::]/", "http://[fd00:ec2::254]/", "http://[64:ff9b::a9fe:a9fe]/", "http://[2002:7f00:1::]/",
    "http://[2001:0:7f00:1::]/", "http://168.63.129.16/", "http://①②⑦.0.0.1/", "https://example.com:444/", "data:text/html,x", "http://x.home/",
  ])("odmítne %s", (url) => expect(() => parsePublicUrl(url)).toThrow());

  let hits: string[] = [];
  let base = "";
  const server = http.createServer((req, res) => {
    hits.push(req.url!);
    const body = Buffer.alloc(200_000, "a");
    if (req.url === "/br") return void res.writeHead(200, { "content-encoding": "br" }).end(brotliCompressSync(body));
    if (req.url === "/deflate") return void res.writeHead(200, { "content-encoding": "deflate" }).end(deflateSync(body));
    if (req.url === "/broken") return void res.writeHead(200, { "content-encoding": "gzip" }).end(gzipSync(body).subarray(20));
    if (req.url === "/plain") return void res.writeHead(200).end(body);
    if (req.url === "/file") return void res.writeHead(302, { location: "file:///etc/passwd" }).end();
    if (req.url === "/port") return void res.writeHead(302, { location: "http://example.com:6379/" }).end();
    if (req.url === "/six") return void res.writeHead(302, { location: "http://[::ffff:169.254.169.254]/" }).end();
    res.writeHead(200).end("ok");
  });
  beforeAll(async () => {
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });
  const local = createSafeFetch({ parse: (u) => (u.startsWith(base) ? new URL(u) : parsePublicUrl(u)), allowed: () => true });

  it.each(["/br", "/deflate", "/plain"])("limit velikosti platí i pro %s", async (path) => {
    await expect(local(base + path, { maxBytes: 100_000 })).rejects.toMatchObject({ problem: "tooLarge" });
    expect((await local(base + path)).body).toHaveLength(200_000);
  });
  it("poškozená komprese skončí chybou, ne čekáním", () => expect(local(`${base}/broken`)).rejects.toMatchObject({ problem: "failed" }));
  it.each([["/file", "invalid"], ["/port", "blocked"], ["/six", "blocked"]])("přesměrování %s zastaví", (path, problem) =>
    expect(local(base + path)).rejects.toMatchObject({ problem }));
  it("kontroluje adresu, na kterou se opravdu připojí, a při neveřejné server nic nedostane", async () => {
    hits = [];
    const guarded = createSafeFetch({ parse: (u) => new URL(u), allowed: isPublicAddress });
    await expect(guarded(base.replace("127.0.0.1", "localhost"))).rejects.toMatchObject({ problem: "blocked" });
    expect(hits).toEqual([]);
  });
});

describe("schválně rozbité stránky", () => {
  const fill = (s: string) => s.repeat(Math.ceil(1_500_000 / s.length));
  it.each([
    ["<"], ["<script "], ['<script type="application/ld+json">'], ["<meta "], ["<title "], ['<meta property="og:title">'], ["<a "], ["\r"], ["&amp;"],
  ])("%j milionkrát za sebou server nezastaví", (piece) => {
    const html = fill(piece);
    const start = performance.now();
    parseProductPage(html);
    parseRecipePage(html);
    pageText(html);
    // Rezerva pro pomalý stroj. Dřív to byly minuty.
    expect(performance.now() - start).toBeLessThan(5000);
  });
  it("značky čte stejně jako dřív", () => {
    expect(replaceTags("a<b>c</b> 1 < 2 <i", "|", 10)).toBe("a|c| 1 < 2 <i");
    expect(replaceTags("a<123456>b<1>c", "", 5)).toBe("a<123456>bc");
    expect(cut("x<SCRIPT a=1>k</Script>y<script>z", ["script"])).toEqual({ rest: "x </Script>y ", inside: [{ head: "<script a=1>", body: "k" }] });
    expect([...openTags("<metadata><meta a><meta>", ["meta"])].map((t) => t.start)).toEqual([10, 18]);
  });
});

describe("odkazy a obrázky z cizích dat", () => {
  const coupon = { id: "1", store: "X", discount: { type: "percent", value: 5 }, code: null, validUntil: null, minPurchase: null, conditions: null, category: null };
  it.each(["javascript:alert(1)", "JaVaScRiPt:alert(1)", " javascript:alert(1)", "data:text/html,x", "vbscript:x", "file:///x", "//evil.example"])("%s není povolený odkaz", (url) => {
    expect(couponSchema.safeParse({ ...coupon, url }).success).toBe(false);
    expect(compareItemSchema.shape.url.safeParse(url).success).toBe(false);
  });
  it("feed nepustí odkaz ani fotku mimo https a cizí domény", () => {
    const item = (url: string, image: string) => `<SHOPITEM><PRODUCTNAME>A &lt;img src=x onerror=alert(1)&gt; B</PRODUCTNAME><URL>${url}</URL><IMGURL>${image}</IMGURL></SHOPITEM>`;
    const read = (xml: string) => parseProductFeed(xml, { name: "X", url: "https://shop.example/feed.xml" }, "2026-12-29T00:00:00Z");
    expect(read(item("javascript:alert(1)", "https://shop.example/a.jpg"))).toEqual([]);
    expect(read(item("https://shop.example/1", "https://evil.example/a.jpg"))).toMatchObject([{ name: "A B", images: [] }]);
  });
  it("AI nesmí přidat odkaz, který v podkladech není", () => {
    const facts = { products: [{ name: "Káva z kava.example" }] };
    expect(unsupportedLinks("Vyhrála káva z kava.example, má nejnižší cenu.", facts)).toEqual([]);
    for (const text of ["Kup na evil.com.", "Napiš na a@b.cz", "Viz https://evil.example/x", "Jdi na www.evil.cz"]) expect(unsupportedLinks(text, facts), text).not.toEqual([]);
    expect(unsupportedLinks("Stojí 24.90 Kč, tj. méně. Druhá má 1,5 l.", facts)).toEqual([]);
  });
});

describe("hlavičky a tajemství", () => {
  it("CSP pustí jen vlastní skripty, databáze fotek a Supabase", () => {
    const policy = contentSecurityPolicy("abc", { supabaseUrl: "https://x.supabase.co/" });
    const rule = (name: string) => policy.split("; ").find((r) => r.startsWith(`${name} `));
    expect(rule("script-src")).toBe("script-src 'nonce-abc' 'strict-dynamic' 'wasm-unsafe-eval'");
    expect(rule("connect-src")).toBe("connect-src 'self' https://x.supabase.co wss://x.supabase.co");
    expect(rule("img-src")).toContain("https://images.openbeautyfacts.org");
    expect(rule("img-src")).not.toMatch(/https:( |$)/);
    expect(contentSecurityPolicy("abc", { feeds: true })).toContain("blob: https:;");
  });
  it("tajný klíč Supabase pozná, veřejný pustí", () => {
    const jwt = (role: string) => `a.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.c`;
    expect([isSecretKey("sb_secret_x"), isSecretKey(jwt("service_role"))]).toEqual([true, true]);
    expect([isSecretKey("sb_publishable_x"), isSecretKey(jwt("anon")), isSecretKey("cokoli")]).toEqual([false, false, false]);
  });
});

describe("api/seznam", () => {
  const user = "00000000-0000-4000-8000-000000000001";
  const post = (body: string, headers: Record<string, string> = {}) =>
    POST(new NextRequest("https://kosik.example/api/seznam", { method: "POST", body, headers: { host: "kosik.example", origin: "https://kosik.example", ...headers } }));
  const good = JSON.stringify({ list: { user }, save: [], remove: [] });
  beforeEach(() => {
    context.headers = from({ "x-forwarded-for": "9.9.9.2" });
    context.session = { userId: user };
    context.saved = [];
  });
  it("cizí ani nečitelný původ neprojde", async () => {
    for (const origin of ["https://evil.example", "null", "nesmysl"]) expect((await post(good, { origin })).status, origin).toBe(403);
  });
  it("vlastní požadavek projde, cizí účet ne", async () => {
    expect((await post(good)).status).toBe(200);
    context.session = { userId: "00000000-0000-4000-8000-000000000002" };
    expect((await post(good)).status).toBe(401);
  });
  it("velké tělo odmítne, i když lže o délce", async () => {
    expect((await post("x".repeat(1_600_000), { "content-length": "10" })).status).toBe(413);
    expect((await post("{")).status).toBe(400);
    expect(context.saved).toEqual([]);
  });
});

it("vadné řádky od cizího člověka neshodí seznam majitele", () => {
  const row = { id: "44444444-4444-4444-8444-444444444444", name: "Mléko", category: "dairy", quantity: 1, store: null, done: false, uses: [], listId: null, price: null };
  expect(readItems([row, { ...row, uses: [{ dish: 5 }] }, { ...row, id: "11111111-1111-1111-1111-111111111111" }, { ...row, name: "   " }, null])).toEqual([row, row]);
  expect(() => readItems(null)).toThrow();
});

describe("odkaz z e-mailu", () => {
  const visit = async (query: string, { cookie = "", profile = null as object | null } = {}) => {
    const signOut = vi.fn(async () => ({}));
    const from = () => ({ select: () => ({ maybeSingle: async () => ({ data: profile, error: null }) }) });
    context.client = { from, auth: { signOut, verifyOtp: async () => ({ error: null }), exchangeCodeForSession: async () => ({ error: null }) } };
    const response = await callback(new NextRequest(`https://kosik.example/auth/callback?${query}`, { headers: { cookie } }));
    return { to: response.headers.get("location"), signedOut: signOut.mock.calls.length > 0 };
  };
  it("v prohlížeči, který o něj nepožádal, nový účet jen ověří a nepřihlásí", async () => {
    for (const type of ["email", "recovery"]) {
      expect(await visit(`token_hash=x&type=${type}`)).toEqual({ to: "https://kosik.example/ucet/prihlaseni?stav=odkaz", signedOut: true });
    }
  });
  it("ve stejném prohlížeči a u účtu s profilem funguje dál", async () => {
    expect(await visit("token_hash=x&type=email", { cookie: "kosik_odkaz=1" })).toEqual({ to: "https://kosik.example/pruvodce", signedOut: false });
    expect(await visit("token_hash=x&type=recovery", { profile: { user_id: "a" } })).toEqual({ to: "https://kosik.example/ucet/nove-heslo", signedOut: false });
  });
  it("neposílá na cizí adresy", async () => {
    for (const next of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)"]) {
      expect((await visit(`code=x&next=${encodeURIComponent(next)}`)).to, next).toBe("https://kosik.example/");
    }
  });
});
