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

export type Alternatives = Record<"cheaper" | "better" | "value", string | null>;

/**
 * Tři alternativy k jednomu produktu, spočítané jen ze známých údajů.
 * "Lepší" se řídí hodnocením, a když ho produkt nemá, tak složením.
 */
export function findAlternatives(products: ComparedProduct[], id: string): Alternatives & { by: "quality" | "composition" | null } {
  const base = products.find((p) => p.id === id);
  const others = products.filter((p) => p.id !== id);
  const by = base?.quality != null ? "quality" : base?.composition != null ? "composition" : null;
  const result: ReturnType<typeof findAlternatives> = { cheaper: null, better: null, value: null, by };
  if (!base) return result;

  // Ceny se porovnávají po dvojicích: cena za jednotku, když ji znají oba produkty.
  const priced = others.flatMap((p) => {
    const [own, other] = criterionValues([base, p], "price");
    return own != null && other != null ? [{ p, own, other }] : [];
  });
  result.cheaper = priced.filter((x) => x.other < x.own).sort((a, b) => a.other / a.own - b.other / b.own)[0]?.p.id ?? null;
  const baseScore = by && base[by];
  if (by && baseScore != null) {
    const rated = others.filter((p) => (p[by] ?? 0) > baseScore);
    result.better = rated.sort((a, b) => b[by]! - a[by]!)[0]?.id ?? null;
    const ratio = ({ p, own, other }: (typeof priced)[number]) => ((p[by] ?? 0) / Math.max(baseScore, 1)) * (own / other);
    result.value = priced.filter((x) => ratio(x) > 1).sort((a, b) => ratio(b) - ratio(a))[0]?.p.id ?? null;
  }
  return result;
}
