import { emptyItem } from "./compare-item";
import { hostLabel } from "./deals";
import type { AiProductShot } from "./ai";
import { parseAmount, parseDuration } from "./product-page";
import type { CompareItem } from "./schemas";

/** Název produktu z adresy: "/siguro-vt-h311b-turbovac-d12830052.htm" → "Siguro VT H311B Turbovac". Nečitelná adresa dá prázdný text. */
export function nameFromUrl(url: URL): string {
  let path = url.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    // Poškozené kódování necháme, jak je.
  }
  const words = path.split("/")
    .map((part) => part.replace(/\.(html?|php|aspx?)$/i, "").split(/[-_+\s]+/).filter(Boolean))
    // Čísla na konci a zkratky jako "d12830052" nebo "p123" jsou čísla zboží, ne název.
    .map((part) => part.filter((w, i) => !(/^[a-z]?\d{4,}$/i.test(w) && (i === 0 || i === part.length - 1))))
    .filter((part) => part.length > 1 && part.some((w) => /\p{L}{3}/u.test(w)))
    .sort((a, b) => b.length - a.length)[0] ?? [];
  return words.map((w) => (/\d/.test(w) || /^[^aeiouyáéíóúůýěäöü\d]{2,4}$/i.test(w) ? w.toUpperCase() : w[0]!.toUpperCase() + w.slice(1))).join(" ").slice(0, 120);
}

/** Rozepsaný produkt z odkazu, který obchod nenechal načíst. Cenu ani parametry z adresy nepoznáme. */
export function itemFromLink(text: string, key: string, loadedAt: string): CompareItem | null {
  const link = text.trim().replace(/^www\./i, "https://www.");
  if (!/^https?:\/\//i.test(link) || !URL.canParse(link)) return null;
  const url = new URL(link);
  return { ...emptyItem(key, nameFromUrl(url), loadedAt), store: hostLabel(url.hostname).slice(0, 60) || null, url: url.href.length <= 2000 ? url.href : null };
}

/** Doplní rozepsaný produkt o údaje opsané ze snímku. Odkaz a obchod zůstávají. */
export function fillFromShot(item: CompareItem, shot: AiProductShot): CompareItem {
  const koruna = shot.currency === null || shot.currency === "CZK" || shot.currency === "KČ";
  const endurance = shot.parameters.find((p) => /výdrž|battery life/i.test(p.name));
  const next: CompareItem = {
    ...item, name: shot.name, brand: shot.brand,
    price: koruna ? shot.price : null, foreignCurrency: koruna || shot.price === null ? null : shot.currency,
    quality: shot.stars === null ? null : Math.round(shot.stars * 20), ratingCount: shot.stars === null ? null : shot.ratingCount,
    warranty: shot.warrantyMonths, amount: parseAmount(shot.name), durability: endurance ? parseDuration(endurance.value) : null, extra: shot.parameters,
  };
  return { ...next, manual: (["price", "amount", "quality", "durability", "warranty"] as const).filter((k) => next[k] !== null) };
}
