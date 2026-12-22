/**
 * UKÁZKOVÁ DATA. Obchody, produkty, ceny, kódy i hlasy jsou smyšlené.
 * Texty jsou v messages/*.json pod klíčem "samples".
 */
import { z } from "zod";
import { addDays } from "@/lib/dates";
import {
  comparedProductSchema, couponSchema, listItemSchema, loyaltyCardSchema,
  productSchema, profileSchema, publicCouponSchema,
} from "@/lib/schemas";

export const sampleProducts = z.array(productSchema).parse([
  { id: "skyr", category: "dairy", pack: { shape: "tub", color: "#5a4fa3", accent: "#e9e4ff" }, cravings: ["sweet", "light"], tastes: { sweet: 2, sour: 3 }, ingredients: ["milk", "blueberry"], allergens: ["milk"], price: 24.9, previousPrice: 32.9, amount: { value: 140, unit: "g" }, store: "market" },
  { id: "chickpeas", category: "snacks", pack: { shape: "bag", color: "#d9661f", accent: "#ffe9c7" }, cravings: ["salty", "spicy"], tastes: { salty: 3, spicy: 4 }, ingredients: ["chickpea", "chili"], allergens: [], price: 39.9, previousPrice: null, amount: { value: 100, unit: "g" }, store: "market" },
  { id: "kimchi", category: "pantry", pack: { shape: "jar", color: "#c5301f", accent: "#fff4e4" }, cravings: ["spicy", "light"], tastes: { spicy: 4, sour: 3, umami: 3 }, ingredients: ["cabbage", "chili"], allergens: ["fish"], price: 89.9, previousPrice: 109.9, amount: { value: 300, unit: "g" }, store: "market" },
  { id: "gingerade", category: "drinks", pack: { shape: "bottle", color: "#e8b02c", accent: "#fffbe6" }, cravings: ["drink", "spicy"], tastes: { sweet: 2, sour: 2, spicy: 2 }, ingredients: ["ginger", "lemon"], allergens: [], price: 32.9, previousPrice: null, amount: { value: 330, unit: "ml" }, store: "market" },
  { id: "chocolate", category: "snacks", pack: { shape: "bar", color: "#4a2a20", accent: "#f2c9a1" }, cravings: ["sweet"], tastes: { sweet: 2, bitter: 4 }, ingredients: ["cocoa"], allergens: ["milk", "soy"], price: 54.9, previousPrice: null, amount: { value: 100, unit: "g" }, store: "market" },
  { id: "pralines", category: "snacks", pack: { shape: "bag", color: "#a8662b", accent: "#ffeacb" }, cravings: ["sweet"], tastes: { sweet: 5 }, ingredients: ["hazelnut", "caramel"], allergens: ["nuts", "milk"], price: 64.9, previousPrice: null, amount: { value: 120, unit: "g" }, store: "market" },
  { id: "olives", category: "pantry", pack: { shape: "jar", color: "#66752b", accent: "#f4f6d8" }, cravings: ["salty"], tastes: { salty: 4, bitter: 2, umami: 2 }, ingredients: ["olive"], allergens: null, price: null, previousPrice: null, amount: { value: 180, unit: "g" }, store: "market" },
  { id: "soup", category: "pantry", pack: { shape: "carton", color: "#d2402f", accent: "#ffe7d6" }, cravings: ["salty", "light"], tastes: { umami: 4, salty: 2, sour: 1 }, ingredients: ["tomato", "basil"], allergens: ["celery"], price: 45.9, previousPrice: null, amount: { value: 500, unit: "ml" }, store: "market" },
  { id: "elderflower", category: "drinks", pack: { shape: "bottle", color: "#7fb08a", accent: "#f6fff0" }, cravings: ["drink", "sweet"], tastes: { sweet: 3, sour: 1 }, ingredients: ["elderflower"], allergens: [], price: 27.9, previousPrice: null, amount: { value: 750, unit: "ml" }, store: "market" },
  { id: "dillSpread", category: "dairy", pack: { shape: "tub", color: "#3f8a5b", accent: "#eafff0" }, cravings: ["salty"], tastes: { salty: 2, sour: 2 }, ingredients: ["milk", "dill"], allergens: ["milk"], price: 34.9, previousPrice: null, amount: { value: 150, unit: "g" }, store: "market" },
]);

export const sampleProfile = profileSchema.parse({
  goals: ["save", "protein"],
  tastes: { sweet: 2, salty: 3, sour: 3, bitter: 2, umami: 4, spicy: 5 },
  likes: ["chickpea", "tomato", "ginger"],
  dislikes: ["dill"],
  allergies: ["nuts"],
  monthlyBudget: 6000,
  householdSize: 2,
  stores: ["market"],
});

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

export const sampleListItems = z.array(listItemSchema).parse([
  { id: "s1", name: { sample: "list.tomatoes" }, category: "produce", quantity: 6, store: "market", done: false },
  { id: "s2", name: { sample: "list.bananas" }, category: "produce", quantity: 4, store: "market", done: true },
  { id: "s3", name: { sample: "list.butter" }, category: "dairy", quantity: 1, store: "market", done: false },
  { id: "s4", name: { sample: "list.bread" }, category: "bakery", quantity: 1, store: "market", done: false },
  { id: "s5", name: { sample: "list.rice" }, category: "pantry", quantity: 2, store: null, done: false },
  { id: "s6", name: { sample: "list.soap" }, category: "household", quantity: 1, store: "drugstore", done: false },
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
