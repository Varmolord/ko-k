/**
 * UKÁZKOVÁ DATA. Obchody, produkty, ceny, kódy i hlasy jsou smyšlené.
 * Texty jsou v messages/*.json pod klíčem "samples".
 */
import { z } from "zod";
import { addDays } from "@/lib/dates";
import {
  comparedProductSchema, publicCouponSchema,
} from "@/lib/schemas";

const comparedSet = z.object({
  id: z.enum(["oat", "headphones"]),
  durabilityUnit: z.enum(["days", "hours"]),
  products: z.array(comparedProductSchema).min(2).max(5),
});
export type ComparedSet = z.infer<typeof comparedSet>;

export const sampleComparisons = z.array(comparedSet).parse([
  {
    id: "oat", durabilityUnit: "days", products: [
      { id: "oatA", price: 39.9, amount: { value: 1000, unit: "ml" }, quality: 70, composition: 82, durability: 5, warranty: null },
      { id: "oatB", price: 54.9, amount: { value: 1000, unit: "ml" }, quality: 86, composition: 90, durability: 4, warranty: null },
      { id: "oatC", price: 32.9, amount: { value: 750, unit: "ml" }, quality: 66, composition: 60, durability: 5, warranty: null },
      { id: "oatD", price: 29.9, amount: { value: 1000, unit: "ml" }, quality: 61, composition: null, durability: 3, warranty: null },
    ],
  },
  {
    id: "headphones", durabilityUnit: "hours", products: [
      { id: "phonesA", price: 1290, amount: null, quality: 72, composition: null, durability: 30, warranty: 24 },
      { id: "phonesB", price: 1990, amount: null, quality: 85, composition: null, durability: 45, warranty: 36 },
      { id: "phonesC", price: 890, amount: null, quality: 61, composition: null, durability: 22, warranty: 24 },
      { id: "phonesD", price: 2490, amount: null, quality: 88, composition: null, durability: 40, warranty: null },
    ],
  },
]);

const sampleCoupon = publicCouponSchema.omit({ source: true, conditions: true, url: true }).extend({
  id: z.enum(["pubPantry", "pubHousehold", "pubElectro"]),
  store: z.enum(["market", "drugstore", "electro"]),
});

/** Data platnosti se počítají od dneška, aby ukázka nezestárla. */
export function samplePublicCoupons(today: string) {
  return z.array(sampleCoupon).parse([
    { id: "pubPantry", store: "market", category: "pantry", discount: { type: "percent", value: 10 }, code: "UKAZKATRV10", validUntil: addDays(today, 9), minPurchase: 300, verifiedAt: addDays(today, -1), affiliate: false, worked: 41, failed: 5 },
    { id: "pubHousehold", store: "drugstore", category: "household", discount: { type: "amount", value: 50 }, code: "UKAZKA50", validUntil: addDays(today, 3), minPurchase: 400, verifiedAt: addDays(today, -2), affiliate: true, worked: 12, failed: 9 },
    { id: "pubElectro", store: "electro", category: null, discount: { type: "percent", value: 25 }, code: "UKAZKA25", validUntil: null, minPurchase: null, verifiedAt: addDays(today, -6), affiliate: true, worked: 0, failed: 0 },
  ]);
}
