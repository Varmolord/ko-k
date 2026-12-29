import { isIP } from "node:net";

/** IPv6 adresa rozepsaná na 8 skupin. Domácnost jich dostává celý blok /64, proto se počítá jen začátek. */
function network(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped) return mapped;
  if (isIP(ip) !== 6) return ip;
  const [head = "", tail] = new URL(`http://[${ip}]/`).hostname.slice(1, -1).split("::");
  const left = head.split(":").filter(Boolean);
  const right = tail?.split(":").filter(Boolean) ?? [];
  return [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right].slice(0, 4).join(":");
}

/**
 * Adresa, podle které se počítají limity. Začátek x-forwarded-for si může napsat kdokoli, proto se bere
 * hlavička, kterou Vercel vždy přepíše, a jinde poslední záznam, tedy ten od vlastní proxy.
 */
export function clientIp(headers: Pick<Headers, "get">, onVercel = Boolean(process.env.VERCEL)): string {
  const header = onVercel ? (headers.get("x-vercel-forwarded-for") ?? headers.get("x-real-ip")) : headers.get("x-forwarded-for");
  const ip = header?.split(",").at(onVercel ? 0 : -1)?.trim().replace(/%.*$/, "") ?? "";
  return isIP(ip) ? network(ip) : "unknown";
}
