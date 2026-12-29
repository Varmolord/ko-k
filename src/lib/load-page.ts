import "server-only";
import { isAllowedByRobots } from "./robots";
import { safeFetch, SafeFetchError, USER_AGENT, type Page } from "./safe-fetch";

export type PageProblem = "invalid" | "robots" | "refused" | "unreachable";
export type LoadedPage = { ok: true; page: Page } | { ok: false; problem: PageProblem };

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
    // Místo pravidel přišla webová stránka nebo zákaz: web roboty zastavuje kontrolou.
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

async function obstacle(url: URL): Promise<PageProblem | null> {
  const robots = await robotsFor(url.origin);
  if ("problem" in robots) return robots.problem;
  return isAllowedByRobots(robots.text, USER_AGENT, url.pathname + url.search) ? null : "robots";
}

/** Načte cizí stránku, jen když to web robotům dovoluje. */
export async function loadPage(url: URL): Promise<LoadedPage> {
  try {
    const before = await obstacle(url);
    if (before) return { ok: false, problem: before };
    const page = await safeFetch(url.href);
    // Po přesměrování jinam platí pravidla cílového webu.
    const after = page.url.origin === url.origin ? null : await obstacle(page.url);
    if (after) return { ok: false, problem: after };
    if (isRefusal(page.status)) return { ok: false, problem: "refused" };
    if (page.status !== 200 || !/html/i.test(page.type)) return { ok: false, problem: "unreachable" };
    return { ok: true, page };
  } catch (error) {
    const problem = error instanceof SafeFetchError ? error.problem : "failed";
    return { ok: false, problem: problem === "invalid" || problem === "blocked" ? "invalid" : "unreachable" };
  }
}
