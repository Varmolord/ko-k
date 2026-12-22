import { unitPrice } from "./pricing";
import type { ComparedProduct, Priority } from "./schemas";

/** Hodnota kritéria. U ceny rozhoduje cena za jednotku, když ji znají všechny produkty. */
export function criterionValues(products: ComparedProduct[], priority: Priority): (number | null)[] {
  if (priority !== "price") return products.map((p) => p[priority]);
  const units = products.map((p) => unitPrice(p.price, p.amount));
  const comparable = units.every((u) => u !== null && u.per === units[0]?.per);
  return comparable ? units.map((u) => u?.value ?? null) : products.map((p) => p.price);
}

export type Comparison = {
  /** Skóre 0–100 podle pořadí produktů, null když nešlo počítat. */
  scores: (number | null)[];
  winners: string[];
  counted: Priority[];
  /** Kritéria vynechaná proto, že u některého produktu chybí údaj. */
  skipped: Priority[];
};

/**
 * Každá priorita má stejnou váhu. Priorita se započítá, jen když ji mají
 * vyplněnou všechny produkty, jinak by chybějící údaj někoho zvýhodnil.
 */
export function compare(products: ComparedProduct[], priorities: Priority[]): Comparison {
  const counted: Priority[] = [];
  const skipped: Priority[] = [];
  const totals = products.map(() => 0);

  for (const priority of priorities) {
    const values = criterionValues(products, priority);
    const known = values.filter((v) => v !== null);
    if (known.length !== products.length) {
      skipped.push(priority);
      continue;
    }
    counted.push(priority);
    const min = Math.min(...known);
    const max = Math.max(...known);
    known.forEach((value, i) => {
      const position = max === min ? 1 : (value - min) / (max - min);
      totals[i] = (totals[i] ?? 0) + (priority === "price" && max !== min ? 1 - position : position);
    });
  }

  if (counted.length === 0 || products.length < 2) {
    return { scores: products.map(() => null), winners: [], counted, skipped };
  }
  const scores = totals.map((t) => Math.round((t / counted.length) * 100));
  const best = Math.max(...scores);
  return { scores, winners: products.filter((_, i) => scores[i] === best).map((p) => p.id), counted, skipped };
}

/** V čem je produkt nejlepší a nejhorší. Shodné hodnoty se nepočítají. */
export function prosAndCons(products: ComparedProduct[], id: string, priorities: readonly Priority[]) {
  const index = products.findIndex((p) => p.id === id);
  const pros: Priority[] = [];
  const cons: Priority[] = [];
  for (const priority of priorities) {
    const values = criterionValues(products, priority);
    const known = values.filter((v) => v !== null);
    const own = values[index] ?? null;
    if (own === null || known.length < 2) continue;
    const min = Math.min(...known);
    const max = Math.max(...known);
    if (min === max) continue;
    const [best, worst] = priority === "price" ? [min, max] : [max, min];
    if (own === best) pros.push(priority);
    if (own === worst) cons.push(priority);
  }
  return { pros, cons };
}

export type Alternatives = Record<"cheaper" | "better" | "value", ComparedProduct | null>;

/** Tři alternativy k jednomu produktu, spočítané jen ze známých údajů. */
export function findAlternatives(products: ComparedProduct[], id: string): Alternatives {
  const prices = criterionValues(products, "price");
  const rows = products.map((product, i) => ({ product, price: prices[i] ?? null, quality: product.quality }));
  const base = rows.find((r) => r.product.id === id);
  const none: Alternatives = { cheaper: null, better: null, value: null };
  if (!base || base.price === null) return none;
  const basePrice = base.price;
  const others = rows.filter(
    (r): r is { product: ComparedProduct; price: number; quality: number | null } => r !== base && r.price !== null,
  );
  const cheaper = others.filter((r) => r.price < basePrice).sort((a, b) => a.price - b.price)[0];
  if (base.quality === null) return { ...none, cheaper: cheaper?.product ?? null };

  const baseQuality = base.quality;
  const rated = others.flatMap((r) => (r.quality === null ? [] : [{ ...r, quality: r.quality }]));
  const better = rated.filter((r) => r.quality > baseQuality).sort((a, b) => b.quality - a.quality)[0];
  const value = rated
    .filter((r) => r.quality / r.price > baseQuality / basePrice)
    .sort((a, b) => b.quality / b.price - a.quality / a.price)[0];
  return { cheaper: cheaper?.product ?? null, better: better?.product ?? null, value: value?.product ?? null };
}
