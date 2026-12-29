import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

/**
 * Stahuje cizí stránky na přání uživatele, a proto se brání SSRF:
 * jen http(s) na běžných portech, jen veřejné IP adresy a kontrola po každém
 * přesměrování. Spojení jde na adresu, která prošla kontrolou, takže ji mezi
 * kontrolou a stažením nejde přes DNS podvrhnout.
 */
export type FetchProblem = "invalid" | "blocked" | "timeout" | "tooLarge" | "refused" | "notHtml" | "failed";
export class SafeFetchError extends Error {
  constructor(readonly problem: FetchProblem) {
    super(problem);
  }
}

const v4 = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
  // Veřejně vypadající adresa, na které má Azure vnitřní službu serveru.
  ["168.63.129.16", 32],
] as const) v4.addSubnet(net, bits, "ipv4");
const v6Public = new BlockList();
v6Public.addSubnet("2000::", 3, "ipv6");
const v6Special = new BlockList();
// Rozsahy, které v sobě umí nést adresu IPv4 nebo nejsou veřejné.
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) v6Special.addSubnet(net, bits, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return !v4.check(ip, "ipv4");
  if (kind === 6) return v6Public.check(ip, "ipv6") && !v6Special.check(ip, "ipv6");
  return false;
}

export function parsePublicUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new SafeFetchError("invalid");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new SafeFetchError("invalid");
  if (url.port || url.username || url.password) throw new SafeFetchError("blocked");
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isIP(host) ? !isPublicAddress(host) : !host.includes(".") || /\.(local|internal|localhost|home|lan|arpa)$/i.test(host)) {
    throw new SafeFetchError("blocked");
  }
  url.hash = "";
  return url;
}

export const USER_AGENT = "KosikBot/0.4 (+https://github.com/Varmolord/ko-k)";
const MAX_BYTES = 3_000_000;
const TIMEOUT = 9_000;
const MAX_REDIRECTS = 4;

export type Page = { status: number; url: URL; type: string; body: string };
type Options = { accept?: string; maxBytes?: number; timeout?: number };
/** Vyměnitelné jen kvůli testům, aplikace vždy používá výchozí hodnoty. */
type Guards = { parse: (input: string) => URL; allowed: (ip: string) => boolean };

export function createSafeFetch({ parse, allowed }: Guards) {
  const lookup: LookupFunction = (hostname, options, callback) => {
    dnsLookup(hostname, { all: true, family: typeof options.family === "number" ? options.family : 0 }).then((found) => {
      // Stačí jediná neveřejná adresa a hostitele odmítneme celého.
      if (found.length === 0 || found.some((a) => !allowed(a.address))) return callback(new SafeFetchError("blocked"), "", 0);
      if (options.all) return callback(null, found);
      callback(null, found[0]!.address, found[0]!.family);
    }, () => callback(new SafeFetchError("failed"), "", 0));
  };

  const once = (url: URL, accept: string, maxBytes: number, signal: AbortSignal) =>
    new Promise<{ status: number; location: string | undefined; type: string; body: string }>((resolve, reject) => {
      const request = (url.protocol === "https:" ? https : http).get(
        url,
        {
          lookup, signal, agent: false,
          headers: { "User-Agent": USER_AGENT, Accept: accept, "Accept-Language": "cs,en;q=0.7", "Accept-Encoding": "gzip, br, deflate" },
        },
        (response) => {
          const status = response.statusCode ?? 0;
          const type = response.headers["content-type"] ?? "";
          if (status >= 300 && status < 400 && response.headers.location) {
            response.destroy();
            return resolve({ status, location: response.headers.location, type, body: "" });
          }
          const encoding = response.headers["content-encoding"];
          const decoder = encoding === "gzip" ? createGunzip() : encoding === "br" ? createBrotliDecompress() : encoding === "deflate" ? createInflate() : null;
          const stream = decoder ? response.pipe(decoder) : response;
          response.on("error", reject);
          const chunks: Buffer[] = [];
          let size = 0;
          // Limit platí až po rozbalení, jinak by ho obešel malý soubor s obřím obsahem.
          stream.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > maxBytes) {
              request.destroy();
              stream.destroy();
              return reject(new SafeFetchError("tooLarge"));
            }
            chunks.push(chunk);
          });
          stream.on("error", (error) => {
            request.destroy();
            reject(error);
          });
          stream.on("end", () => {
            const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? "utf-8";
            let text: TextDecoder;
            try {
              text = new TextDecoder(charset);
            } catch {
              text = new TextDecoder();
            }
            resolve({ status, location: undefined, type, body: text.decode(Buffer.concat(chunks)) });
          });
        },
      );
      request.on("error", reject);
    });

  return async function safeFetch(input: string, options: Options = {}): Promise<Page> {
    const signal = AbortSignal.timeout(options.timeout ?? TIMEOUT);
    let url = parse(input);
    try {
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const result = await once(url, options.accept ?? "text/html,application/xhtml+xml", options.maxBytes ?? MAX_BYTES, signal);
        if (result.location === undefined) return { status: result.status, url, type: result.type, body: result.body };
        url = parse(new URL(result.location, url).href);
      }
      throw new SafeFetchError("failed");
    } catch (error) {
      if (error instanceof SafeFetchError) throw error;
      if (signal.aborted) throw new SafeFetchError("timeout");
      throw new SafeFetchError("failed");
    }
  };
}

export const safeFetch = createSafeFetch({ parse: parsePublicUrl, allowed: isPublicAddress });
