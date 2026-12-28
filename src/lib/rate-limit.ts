import "server-only";
import { headers } from "next/headers";

const hits = new Map<string, number[]>();

/**
 * Brzda proti zahlcení, drží se v paměti jedné instance serveru.
 * Placené dotazy na AI hlídá přesný limit v databázi.
 */
export async function withinRate(action: string, max: number, windowMs = 60_000): Promise<boolean> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const key = `${action}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) return false;
  if (hits.size > 5000) hits.clear();
  hits.set(key, [...recent, now]);
  return true;
}
