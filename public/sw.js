/*
 * Offline režim Košíku. V mezipaměti je jen stránka /offline a její soubory.
 * Stahuje se bez cookies, takže v ní nejsou žádné osobní údaje. Seznam a karty
 * čte stránka ze šifrovaného úložiště zařízení.
 */
const PREFIX = "kosik-offline-";
const PAGE = "/offline";
const ART = "/art.svg";
const PATIENCE = 10000;
let preparing = null;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("message", (event) => {
  if (event.data?.type !== "prepare") return;
  preparing = (preparing ?? Promise.resolve()).then(() => prepare(event.data)).catch(() => {});
  event.waitUntil(preparing);
});

const assetsIn = (text, base) => {
  const found = new Set();
  for (const [path] of text.matchAll(/(?:\/_next\/)?static\/[\w./~%-]+\.(?:js|css|woff2)(?:\?[\w=&.-]+)?/g)) {
    found.add(new URL(path.startsWith("/_next/") ? path : `/_next/${path}`, base).href);
  }
  return found;
};

/** Stáhne kopii pro danou verzi, jazyk a vzhled. Starou smaže, až když je nová celá. */
async function prepare({ version, locale, theme }) {
  const name = `${PREFIX}${version}-${locale}-${theme}`;
  if (await (await caches.open(name)).match(PAGE)) return;
  const page = await fetch(PAGE, { credentials: "omit", cache: "no-store", headers: { "x-kosik-locale": locale, "x-kosik-theme": theme } });
  if (!page.ok || page.redirected) return caches.delete(name);
  const cache = await caches.open(name);
  const load = async (url) => {
    const response = await fetch(url, { credentials: "omit" });
    if (!response.ok) throw new Error(url);
    await cache.put(url, response.clone());
    return response;
  };
  for (const url of assetsIn(await page.clone().text(), self.location.origin)) {
    const response = await load(url);
    if (!url.includes(".css")) continue;
    const css = await response.text();
    for (const [, path] of css.matchAll(/url\(["']?([^"')]+\.woff2[^"')]*)["']?\)/g)) await load(new URL(path, url).href);
  }
  await load(new URL(ART, self.location.origin).href);
  // Stránka nakonec: její přítomnost znamená, že je kopie úplná.
  await cache.put(PAGE, page);
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== name) await caches.delete(key);
}

async function navigate(request, url) {
  const offline = await caches.match(PAGE);
  if (url.pathname === PAGE) return offline ?? fetch(request);
  if (!offline) return fetch(request);
  try {
    // V obchodě bývá signál, který nic nedoručí. Nečekáme na něj donekonečna.
    return await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), PATIENCE)),
    ]);
  } catch {
    return Response.redirect(`${PAGE}?z=${encodeURIComponent(url.pathname)}`);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") event.respondWith(navigate(request, url));
  else if (url.pathname === ART) event.respondWith(fetch(request).catch(async () => (await caches.match(ART, { ignoreSearch: true })) ?? Response.error()));
  else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)));
  }
});
