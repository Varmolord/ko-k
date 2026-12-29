import "server-only";
import { headers } from "next/headers";
import { clientIp } from "./client-ip";

const MAX_KEYS = 5000;
const hits = new Map<string, number[]>();

/**
 * Brzda proti zahlcení, drží se v paměti jedné instance serveru.
 * Placené dotazy na AI hlídá přesný limit v databázi.
 */
export async function withinRate(action: string, max: number, windowMs = 60_000): Promise<boolean> {
  return take(`${action}:${clientIp(await headers())}`, max, windowMs);
}

/** Společný limit celé instance, například pro cizí databázi, která počítá dotazy podle adresy serveru. */
export const serverSlot = (action: string, max: number, windowMs = 60_000): boolean => take(`server:${action}`, max, windowMs);

function take(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) return false;
  // Znovu vložený klíč jde na konec, takže při zaplnění vypadne ten nejdéle nečinný a ostatním limit zůstane.
  hits.delete(key);
  if (hits.size >= MAX_KEYS) hits.delete(hits.keys().next().value!);
  hits.set(key, [...recent, now]);
  return true;
}
