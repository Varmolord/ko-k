import type { CompareItem } from "../schemas";

export type LoadProblem = "invalid" | "robots" | "refused" | "noProduct" | "unreachable";
export type LoadResult = { ok: true; item: CompareItem } | { ok: false; problem: LoadProblem };

/**
 * Zdroj produktů pro porovnávač. Každý obchod nebo databáze je samostatný adaptér,
 * nový stačí přidat do seznamu v index.ts. Neznámý údaj vracej jako null, nikdy odhad.
 */
export interface ProductProvider {
  readonly id: string;
  /** Najde kandidáty podle názvu. null = zdroj neodpověděl. */
  search?(query: string): Promise<CompareItem[] | null>;
  /** Najde výrobky ze stejné kategorie, jakou má `item.category`. */
  similar?(category: string): Promise<CompareItem[] | null>;
  /** Pozná svoji adresu. Vyhrává první adaptér, který vrátí true. */
  accepts?(url: URL): boolean;
  load?(url: URL): Promise<LoadResult>;
}
