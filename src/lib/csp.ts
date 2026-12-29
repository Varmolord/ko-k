import { productDbIds, productDbs } from "./product-db";

type Setup = { supabaseUrl?: string | undefined; feeds?: boolean; dev?: boolean };

/**
 * Pravidla, co smí stránka spustit a kam se připojit. Skripty jen s jednorázovým číslem od serveru,
 * takže text podstrčený z cizí stránky se nespustí, ani kdyby ho aplikace omylem vložila jako HTML.
 */
export function contentSecurityPolicy(nonce: string, { supabaseUrl, feeds = false, dev = false }: Setup): string {
  const supabase = supabaseUrl && URL.canParse(supabaseUrl) ? new URL(supabaseUrl).origin : null;
  const images = productDbIds.map((db) => `https://images.${productDbs[db].site}`);
  return [
    ["default-src", "'self'"],
    // "wasm-unsafe-eval" potřebuje čtečka kódů, plný eval jen vývojový režim Reactu.
    ["script-src", `'nonce-${nonce}'`, "'strict-dynamic'", "'wasm-unsafe-eval'", ...(dev ? ["'unsafe-eval'"] : [])],
    ["style-src", "'self'", "'unsafe-inline'"],
    // Domény fotek z partnerských feedů předem neznáme, bez feedů stačí databáze výrobků.
    ["img-src", "'self'", "data:", "blob:", ...(feeds ? ["https:"] : images)],
    ["font-src", "'self'"],
    ["connect-src", "'self'", ...(supabase ? [supabase, supabase.replace(/^http/, "ws")] : [])],
    ["media-src", "'self'", "blob:"],
    ["worker-src", "'self'"],
    ["manifest-src", "'self'"],
    ["object-src", "'none'"],
    ["base-uri", "'none'"],
    // Přihlášení přes Google a Apple bez JavaScriptu je formulář, který se přesměruje jinam.
    ["form-action", "'self'", ...(supabase ? [supabase, "https://accounts.google.com", "https://appleid.apple.com"] : [])],
    ["frame-ancestors", "'none'"],
  ].map((rule) => rule.join(" ")).join("; ");
}
