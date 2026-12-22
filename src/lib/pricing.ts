import type { Amount } from "./schemas";

export type UnitPrice = { value: number; per: "kg" | "l" };

export function unitPrice(price: number | null, amount: Amount | null): UnitPrice | null {
  if (price === null || amount === null) return null;
  return { value: (price / amount.value) * 1000, per: amount.unit === "g" ? "kg" : "l" };
}

/** Celá procenta slevy, nebo null, když nejde o skutečné zlevnění. */
export function discountPercent(price: number | null, previous: number | null): number | null {
  if (price === null || previous === null || previous <= price) return null;
  return Math.round((1 - price / previous) * 100);
}
