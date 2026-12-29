import type { Facts } from "./facts";
import { materialFit, materialsOf } from "./materials";
import type { BrandChoice, CompareItem, Goal } from "./schemas";
import { matchScore, wordsOf } from "./word-match";

/** Cíle, které mění výběr potravin. "Ušetřit" se řídí cenou, zbytek jen tipy. */
export const foodGoals = ["nontoxic", "healthy", "lose", "gain", "recomp", "protein"] as const satisfies readonly Goal[];
export type FoodGoal = (typeof foodGoals)[number];
/** Z těchto platí nejvýš jeden. */
export const bodyGoals = ["lose", "gain", "recomp"] as const satisfies readonly Goal[];
export const otherGoals = ["nontoxic", "healthy", "protein", "save", "quick", "discover"] as const satisfies readonly Goal[];
export const isFoodGoal = (g: Goal): g is FoodGoal => (foodGoals as readonly Goal[]).includes(g);

type Food = { facts: Facts | null; nutriscore: CompareItem["nutriscore"] };
const nutriPoints = { a: 100, b: 75, c: 50, d: 25, e: 0 } as const;
const part = (value: number, full: number) => Math.min(1, Math.max(0, value / full));
/** Kolik energie je z bílkovin. 40 % a víc mají libové maso, tvaroh nebo skyr. */
const proteinShare = (f: Facts) => (f.protein === null || f.kcal === null ? null : f.kcal < 5 ? 0 : part((f.protein * 4) / f.kcal, 0.4));

/**
 * Jak výrobek sedí k cíli, 0–100. Pravidla jsou schválně jednoduchá a stejná pro všechny, vysvětluje je stránka porovnávače.
 * null = chybí údaj, bez kterého to nejde říct. Chybějící hodnotu nikdy nehádáme.
 */
const fits: Record<FoodGoal, (p: Food) => number | null> = {
  nontoxic: ({ facts: f }) => (f?.additives == null ? null : Math.max(0, 60 - f.additives * 12) + (f.nova === null ? 10 : [30, 25, 20, 0][f.nova - 1]!) + (f.organic ? 10 : 0)),
  healthy: ({ facts: f, nutriscore }) => (nutriscore === null ? null : nutriPoints[nutriscore] * 0.75 + (f?.nova ? [25, 22, 15, 0][f.nova - 1]! : 10)),
  // Nízká energie na 100 g, a k tomu bílkoviny a vláknina, které zasytí.
  lose: ({ facts: f }) => (f?.kcal == null ? null : (1 - part(f.kcal, 500)) * 55 + (proteinShare(f) ?? 0) * 30 + part(f.fiber ?? 0, 8) * 15),
  gain: ({ facts: f }) => (f?.protein == null ? null : part(f.protein, 25) * 60 + (proteinShare(f) ?? 0) * 25 + part(f.kcal ?? 0, 350) * 15),
  recomp: ({ facts: f }) => (f?.protein == null || f.kcal === null ? null : proteinShare(f)! * 60 + part(f.protein, 25) * 40),
  protein: ({ facts: f }) => (f?.protein == null ? null : part(f.protein, 25) * 100),
};

/** Průměr cílů, které jde spočítat. `missing` je hodnota za cíl bez údajů: v řazení nesmí mezera výrobku pomoct. */
export function foodFit(product: Food, goals: readonly Goal[], missing: number | null = null): number | null {
  const all = goals.filter(isFoodGoal).map((g) => fits[g](product));
  const known = all.some((n) => n !== null) ? all.map((n) => n ?? missing).filter((n) => n !== null) : [];
  return known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null;
}

/** U potravin živiny a složení, u ostatních věcí materiál. */
export function goalFit(item: Pick<CompareItem, "name" | "extra" | "nutriscore" | "facts">, goals: readonly Goal[]): number | null {
  if (item.facts || item.nutriscore) return foodFit(item, goals);
  return goals.includes("nontoxic") ? materialFit(materialsOf(item)) : null;
}

/** Cíle, které jde férově porovnat: údaj musí být u všech výrobků. Když takový není, zbydou ty, kde ho má aspoň někdo. */
export function comparableGoals(items: Parameters<typeof goalFit>[0][], goals: readonly Goal[]): { used: Goal[]; missing: Goal[] } {
  const some = goals.filter((g) => items.some((i) => goalFit(i, [g]) !== null));
  const every = some.filter((g) => items.every((i) => goalFit(i, [g]) !== null));
  const used = every.length ? every : some;
  return { used, missing: goals.filter((g) => isFoodGoal(g) && !used.includes(g)) };
}

export type Reason = { key: "noAdditives" | "additives" | "organic" | "protein" | "kcal" | "nutriscore"; value: number | string };
/** Konkrétní hodnoty, které u cíle rozhodují, nejvýš dvě. */
export function goalReasons({ facts: f, nutriscore }: Food, goals: readonly Goal[]): Reason[] {
  const wanted = goals.filter(isFoodGoal);
  const has = (...any: FoodGoal[]) => any.some((g) => wanted.includes(g));
  const found: Reason[] = [];
  if (has("nontoxic") && f?.additives != null) found.push(f.additives ? { key: "additives", value: f.additives } : { key: "noAdditives", value: 0 });
  if (has("nontoxic") && f?.organic) found.push({ key: "organic", value: 1 });
  if (has("lose") && f?.kcal != null) found.push({ key: "kcal", value: f.kcal });
  if (has("gain", "recomp", "protein", "lose") && f?.protein != null) found.push({ key: "protein", value: f.protein });
  if (has("healthy") && nutriscore) found.push({ key: "nutriscore", value: nutriscore.toUpperCase() });
  return found.slice(0, 2);
}

/** Oblíbená značka k tomu, co člověk hledá nebo přidává: "hrášek" → Bonduelle. */
export function brandFor(name: string, brands: readonly BrandChoice[]): string | null {
  const words = wordsOf(name);
  return brands.find((b) => matchScore(wordsOf(b.item), words) > 0)?.brand ?? null;
}
/** Je to výrobek od značky, kterou si člověk k téhle věci vybral? */
export const isChosenBrand = (p: { name: string; brand: string | null; kind?: string | null }, brands: readonly BrandChoice[]): boolean =>
  brands.some((b) => matchScore(wordsOf(b.item), wordsOf(`${p.name} ${p.kind ?? ""}`)) > 0 && matchScore(wordsOf(b.brand), wordsOf(`${p.brand ?? ""} ${p.name}`)) > 0);
