/**
 * UKÁZKOVÁ DATA. Obchody, produkty, ceny, kódy i hlasy jsou smyšlené.
 * Texty jsou v messages/*.json pod klíčem "samples".
 */
import { z } from "zod";
import { addDays } from "@/lib/dates";
import {
  comparedProductSchema, couponSchema, loyaltyCardSchema, publicCouponSchema,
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

export const sampleCards = z.array(loyaltyCardSchema).parse([
  { id: "cardMarket", store: "market", codeType: "ean13", codeValue: "2000000000008", color: "#8a1550" },
  { id: "cardDrugstore", store: "drugstore", codeType: "qrcode", codeValue: "UKAZKOVA-KARTA-0007", color: "#1b613c" },
  { id: "cardElectro", store: "electro", codeType: "code128", codeValue: "UKAZKA-0042", color: "#20506b" },
]);

/** Data platnosti se počítají od dneška, aby ukázka nezestárla. */
export function sampleCoupons(today: string) {
  return z.array(couponSchema).parse([
    { id: "dairy20", store: "market", discount: { type: "percent", value: 20 }, code: "UKAZKA20", validUntil: addDays(today, 2), minPurchase: 200, used: false },
    { id: "electro300", store: "electro", discount: { type: "amount", value: 300 }, code: "UKAZKA300", validUntil: addDays(today, 24), minPurchase: 2000, used: false },
    { id: "soap10", store: "drugstore", discount: { type: "percent", value: 10 }, code: null, validUntil: addDays(today, 12), minPurchase: null, used: true },
    { id: "bakery15", store: "market", discount: { type: "percent", value: 15 }, code: "UKAZKA15", validUntil: addDays(today, -5), minPurchase: 100, used: false },
  ]);
}

export function samplePublicCoupons(today: string) {
  return z.array(publicCouponSchema).parse([
    { id: "pubPantry", store: "market", category: "pantry", discount: { type: "percent", value: 10 }, code: "UKAZKATRV10", validUntil: addDays(today, 9), minPurchase: 300, verifiedAt: addDays(today, -1), affiliate: false, worked: 41, failed: 5 },
    { id: "pubHousehold", store: "drugstore", category: "household", discount: { type: "amount", value: 50 }, code: "UKAZKA50", validUntil: addDays(today, 3), minPurchase: 400, verifiedAt: addDays(today, -2), affiliate: true, worked: 12, failed: 9 },
    { id: "pubElectro", store: "electro", category: "other", discount: { type: "percent", value: 25 }, code: "UKAZKA25", validUntil: null, minPurchase: null, verifiedAt: addDays(today, -6), affiliate: true, worked: 0, failed: 0 },
  ]);
}
