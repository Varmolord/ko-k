import { z } from "zod";

export const tasteSchema = z.enum(["sweet", "salty", "sour", "bitter", "umami", "spicy"]);
export type Taste = z.infer<typeof tasteSchema>;

export const cravingSchema = z.enum(["sweet", "salty", "spicy", "light", "drink"]);
export type Craving = z.infer<typeof cravingSchema>;

/** Alergeny podle přílohy II nařízení EU č. 1169/2011. */
export const allergenSchema = z.enum([
  "gluten", "crustaceans", "eggs", "fish", "peanuts", "soy", "milk",
  "nuts", "celery", "mustard", "sesame", "sulphites", "lupin", "molluscs",
]);
export type Allergen = z.infer<typeof allergenSchema>;

export const categorySchema = z.enum([
  "produce", "dairy", "bakery", "pantry", "snacks", "drinks", "household", "other",
]);
export type Category = z.infer<typeof categorySchema>;

export const storeSchema = z.enum(["market", "drugstore", "electro"]);
export type StoreId = z.infer<typeof storeSchema>;

export const amountSchema = z.object({
  value: z.number().positive(),
  unit: z.enum(["g", "ml"]),
});
export type Amount = z.infer<typeof amountSchema>;

const tasteLevel = z.number().int().min(0).max(5);
export const tasteScaleSchema = z.record(tasteSchema, tasteLevel);
export type TasteScale = z.infer<typeof tasteScaleSchema>;

/** null vždy znamená "neuvedeno". Nikdy se nenahrazuje odhadem. */
export const productSchema = z.object({
  id: z.string(),
  category: categorySchema,
  pack: z.object({
    shape: z.enum(["tub", "bag", "jar", "bottle", "bar", "carton"]),
    color: z.string(),
    accent: z.string(),
  }),
  cravings: z.array(cravingSchema),
  tastes: z.partialRecord(tasteSchema, tasteLevel),
  ingredients: z.array(z.string()),
  allergens: z.array(allergenSchema).nullable(),
  price: z.number().nonnegative().nullable(),
  previousPrice: z.number().nonnegative().nullable(),
  amount: amountSchema.nullable(),
  store: storeSchema,
});
export type Product = z.infer<typeof productSchema>;

export const profileSchema = z.object({
  goals: z.array(z.enum(["save", "healthy", "protein", "quick", "discover"])),
  tastes: tasteScaleSchema,
  likes: z.array(z.string()),
  dislikes: z.array(z.string()),
  allergies: z.array(allergenSchema),
  monthlyBudget: z.number().nonnegative().nullable(),
  householdSize: z.number().int().positive().nullable(),
  stores: z.array(storeSchema),
});
export type Profile = z.infer<typeof profileSchema>;

export const prioritySchema = z.enum(["price", "quality", "composition", "durability", "warranty"]);
export type Priority = z.infer<typeof prioritySchema>;

export const comparedProductSchema = z.object({
  id: z.string(),
  price: z.number().positive().nullable(),
  amount: amountSchema.nullable(),
  quality: z.number().min(0).max(100).nullable(),
  composition: z.number().min(0).max(100).nullable(),
  durability: z.number().positive().nullable(),
  warranty: z.number().positive().nullable(),
});
export type ComparedProduct = z.infer<typeof comparedProductSchema>;

const isoDate = z.iso.date();

export const couponSchema = z.object({
  id: z.string(),
  store: storeSchema,
  discount: z.discriminatedUnion("type", [
    z.object({ type: z.literal("percent"), value: z.number().positive().max(100) }),
    z.object({ type: z.literal("amount"), value: z.number().positive() }),
  ]),
  code: z.string().nullable(),
  validUntil: isoDate.nullable(),
  minPurchase: z.number().nonnegative().nullable(),
  used: z.boolean(),
});
export type Coupon = z.infer<typeof couponSchema>;

export const publicCouponSchema = couponSchema.omit({ used: true }).extend({
  category: categorySchema,
  verifiedAt: isoDate,
  affiliate: z.boolean(),
  worked: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
});
export type PublicCoupon = z.infer<typeof publicCouponSchema>;

export const loyaltyCardSchema = z.object({
  id: z.string(),
  store: storeSchema,
  codeType: z.enum(["ean13", "ean8", "code128", "qrcode", "azteccode", "pdf417"]),
  codeValue: z.string().min(1),
  color: z.string(),
});
export type LoyaltyCard = z.infer<typeof loyaltyCardSchema>;

export const listItemSchema = z.object({
  id: z.string(),
  /** Ukázkové položky nesou klíč překladu, vlastní položky text od uživatele. */
  name: z.union([z.object({ sample: z.string() }), z.object({ text: z.string().min(1).max(80) })]),
  category: categorySchema,
  quantity: z.number().int().min(1).max(99),
  store: storeSchema.nullable(),
  done: z.boolean(),
});
export type ListItem = z.infer<typeof listItemSchema>;
