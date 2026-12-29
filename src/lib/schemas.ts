import { z } from "zod";
import { factsSchema } from "./facts";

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

export const dietSchema = z.enum(["vegetarian", "vegan", "glutenFree", "lactoseFree"]);
export type Diet = z.infer<typeof dietSchema>;

export const categorySchema = z.enum([
  "produce", "dairy", "bakery", "pantry", "snacks", "drinks", "household", "other",
]);
export type Category = z.infer<typeof categorySchema>;

export const amountSchema = z.object({
  value: z.number().positive(),
  unit: z.enum(["g", "ml"]),
});
export type Amount = z.infer<typeof amountSchema>;

const tasteLevel = z.number().int().min(0).max(5);

/** null vždy znamená "neuvedeno". Nikdy se nenahrazuje odhadem. */
export const foodIdeaSchema = z.object({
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
  suitableFor: z.array(dietSchema).nullable(),
});
export type FoodIdea = z.infer<typeof foodIdeaSchema>;

export const goalSchema = z.enum(["save", "healthy", "protein", "quick", "discover", "nontoxic", "lose", "gain", "recomp"]);
export type Goal = z.infer<typeof goalSchema>;

/** "Hrášek" od "Bonduelle". */
export const brandChoiceSchema = z.object({ item: z.string().trim().min(1).max(40), brand: z.string().trim().min(1).max(40) });
export type BrandChoice = z.infer<typeof brandChoiceSchema>;
export const MAX_BRANDS = 50;

/** Věc z "mám rád" nebo "nemám rád". U jídla nese i hlavní surovinu, kterou uživatel potvrdil. */
export const foodEntrySchema = z.object({
  label: z.string().trim().min(1).max(60),
  kind: z.enum(["ingredient", "dish", "other"]),
  /** Klíč ze slovníku surovin, nebo vlastní text uživatele. null = neuvedeno. */
  ingredient: z.string().trim().min(1).max(60).nullable(),
  /** "Už nikdy": z návrhů zmizí úplně, nejen že klesne. */
  never: z.boolean().optional(),
  /** "Miluju to": patří do "mám rád" a mezi nejoblíbenější. */
  love: z.boolean().optional(),
});
export type FoodEntry = z.infer<typeof foodEntrySchema>;

export const profileSchema = z.object({
  nickname: z.string().trim().max(60).nullable(),
  language: z.enum(["cs", "en"]).nullable(),
  city: z.string().trim().max(80).nullable(),
  goals: z.array(goalSchema).max(9),
  brands: z.array(brandChoiceSchema).max(MAX_BRANDS).default([]),
  /** Chuť bez hodnocení v záznamu chybí, nedoplňuje se střední hodnotou. */
  tastes: z.partialRecord(tasteSchema, tasteLevel),
  likes: z.array(foodEntrySchema).max(100),
  dislikes: z.array(foodEntrySchema).max(100),
  monthlyBudget: z.number().int().min(0).max(1_000_000).nullable(),
  householdSize: z.number().int().min(1).max(20).nullable(),
  stores: z.array(z.string().trim().min(1).max(60)).max(30),
  loyaltyCards: z.boolean(),
  dealAlerts: z.boolean(),
  onboardedAt: z.iso.datetime({ offset: true }).nullable(),
});
export type Profile = z.infer<typeof profileSchema>;

export const emptyProfile: Profile = {
  nickname: null, language: null, city: null, goals: [], brands: [], tastes: {}, likes: [], dislikes: [],
  monthlyBudget: null, householdSize: null, stores: [], loyaltyCards: false, dealAlerts: false, onboardedAt: null,
};

/** Alergie a diety. Existují jen se souhlasem, jeho odvolání smaže celý záznam. */
export const healthSchema = z.object({
  allergies: z.array(allergenSchema).max(14),
  diets: z.array(dietSchema).max(4),
  consentVersion: z.string().min(1).max(20),
  consentedAt: z.iso.datetime({ offset: true }),
});
export type Health = z.infer<typeof healthSchema>;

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

export const durabilityUnits = { hours: 1, days: 24, years: 8760 } as const;

/** Produkt v porovnávači. Ke každému údaji je znát zdroj: `source`, nebo ruční zadání v `manual`. */
export const compareItemSchema = z.object({
  key: z.string().max(80),
  name: z.string().trim().min(1).max(120),
  brand: z.string().max(60).nullable(),
  source: z.enum(["url", "off", "manual"]),
  /** Odkud údaje jsou: adresa stránky a čas načtení. */
  url: z.url({ protocol: /^https?$/ }).nullable(),
  loadedAt: z.iso.datetime(),
  price: z.number().positive().max(10_000_000).nullable(),
  foreignCurrency: z.string().max(3).nullable(),
  /** Obchod, podle kterého se hledá sleva. Z odkazu se bere doména. */
  store: z.string().trim().max(60).nullable().default(null),
  /** Skladem podle obchodu v čase načtení, null = neuvedeno. */
  inStock: z.boolean().nullable(),
  amount: amountSchema.nullable(),
  quality: z.number().min(0).max(100).nullable(),
  ratingCount: z.number().nullable(),
  /** Složení podle Nutri-Score, písmeno se na body převádí v kódu. */
  nutriscore: z.enum(["a", "b", "c", "d", "e"]).nullable(),
  durability: z.object({ value: z.number().positive().max(100_000), unit: z.enum(["hours", "days", "years"]) }).nullable(),
  warranty: z.number().positive().max(600).nullable(),
  extra: z.array(z.object({ name: z.string().max(40), value: z.string().max(100) })).max(40),
  /** Živiny a složení potraviny. null = neuvedeno, nebo to potravina není. */
  facts: factsSchema.nullable().default(null),
  allergens: z.array(allergenSchema).nullable(),
  traces: z.array(allergenSchema),
  ingredients: z.string().max(1500).nullable(),
  /** Kategorie v Open Food Facts pro hledání podobných. */
  category: z.string().max(80).nullable(),
  /** Pole, která uživatel vyplnil nebo opravil ručně. */
  manual: z.array(z.enum(["price", "amount", "quality", "composition", "durability", "warranty"])),
});
export type CompareItem = z.infer<typeof compareItemSchema>;

const isoDate = z.iso.date();

export const codeTypeSchema = z.enum(["ean13", "ean8", "code128", "qrcode", "azteccode", "pdf417"]);
export type CodeType = z.infer<typeof codeTypeSchema>;

const storeName = z.string().trim().min(1).max(60);
const webUrl = z.url({ protocol: /^https?$/ }).max(2000);

export const couponSchema = z.object({
  id: z.string().min(1).max(120),
  store: storeName,
  discount: z.discriminatedUnion("type", [
    z.object({ type: z.literal("percent"), value: z.number().positive().max(100) }),
    z.object({ type: z.literal("amount"), value: z.number().positive().max(1_000_000) }),
    /** Třeba "1+1 zdarma". Do cen se nepočítá. */
    z.object({ type: z.literal("other"), text: z.string().trim().min(1).max(60) }),
  ]),
  code: z.string().trim().min(1).max(500).nullable(),
  validUntil: isoDate.nullable(),
  minPurchase: z.number().nonnegative().max(1_000_000).nullable(),
  conditions: z.string().trim().min(1).max(500).nullable(),
  /** Na co sleva platí, null = na všechno nebo neuvedeno. */
  category: categorySchema.nullable(),
  url: webUrl.nullable(),
});
export type Coupon = z.infer<typeof couponSchema>;

/** Kupón z veřejného zdroje, doplněný o hlasy uživatelů. */
export const publicCouponSchema = couponSchema.extend({
  source: z.object({ id: z.string(), name: z.string() }),
  verifiedAt: isoDate.nullable(),
  affiliate: z.boolean(),
  worked: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
});
export type PublicCoupon = z.infer<typeof publicCouponSchema>;

/** Nabídka barev karty. Uložit jde i libovolná jiná. */
export const cardColors = ["#8a1550", "#c8102e", "#e8590c", "#f2b705", "#1b613c", "#2f9e44", "#0b7285", "#1864ab", "#20506b", "#4a3f8f", "#7a3b12", "#3d4a50", "#111111", "#ffffff"] as const;

/** Soukromá položka peněženky. Ukládá se jen zašifrovaná. */
export const walletItemSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("card"),
    id: z.uuid(),
    name: storeName,
    codeType: codeTypeSchema,
    codeValue: z.string().min(1).max(2000),
    color: z.string().regex(/^#[0-9a-f]{6}$/),
    /** Vlastní vzhled z fotky nebo obrázku, zmenšený v zařízení. */
    image: z.string().max(24_000).regex(/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/).nullable().default(null),
  }),
  couponSchema.extend({
    kind: z.literal("coupon"),
    id: z.uuid(),
    /** Když byl na kupónu čárový kód, vykreslí se u pokladny znovu. */
    codeType: codeTypeSchema.nullable(),
    used: z.boolean(),
  }),
]);
export type WalletItem = z.infer<typeof walletItemSchema>;

/** K jakému jídlu je položka potřeba a kolik přesně, zaokrouhluje se až součet. */
export const itemUseSchema = z.object({
  dish: z.string().trim().min(1).max(60),
  amount: z.number().positive().max(1_000_000),
  unit: z.enum(["g", "ml", "pcs"]),
});
export type ItemUse = z.infer<typeof itemUseSchema>;

/** Cena v Kč. Víc než dvě desetinná místa nedává u peněz smysl. */
export const priceSchema = z.number().min(0).max(100_000).transform((p) => Math.round(p * 100) / 100);

export const listItemSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  category: categorySchema,
  quantity: z.number().int().min(1).max(99),
  store: z.string().max(60).nullable(),
  done: z.boolean(),
  uses: z.array(itemUseSchema).max(20).default([]),
  /** Který další seznam to je. null = hlavní. */
  listId: z.uuid().nullable().default(null),
  /** Cena za kus, u surovin k jídlům za všechno. null = neuvedeno. */
  price: priceSchema.nullable().default(null),
});
export type ListItem = z.infer<typeof listItemSchema>;

/**
 * Položky z databáze. Do sdíleného seznamu může zapsat i cizí člověk mimo aplikaci, vadný řádek proto
 * nesmí shodit celý účet: opravíme ho, nebo vynecháme.
 */
export const readItems = (rows: unknown): ListItem[] =>
  z.array(z.unknown()).parse(rows).flatMap((raw) => {
    const source = z.looseObject({ list_id: z.unknown().optional(), price: z.unknown().optional() }).safeParse(raw).data;
    if (!source) return [];
    const row = { ...source, listId: source.list_id ?? null, price: source.price ?? null };
    const item = listItemSchema.safeParse(row).data ?? listItemSchema.safeParse({ ...row, uses: [], price: null }).data;
    return item ? [item] : [];
  });

/** Další seznam vedle hlavního, třeba na chatu nebo na oslavu. */
export const userListSchema = z.object({ id: z.uuid(), name: z.string().trim().min(1).max(40) });
export type UserList = z.infer<typeof userListSchema>;
export const MAX_LISTS = 20;
/** Kolik položek smí mít účet dohromady. */
export const MAX_ITEMS_TOTAL = 1000;

/** Dokončený nákup v historii. */
export const purchaseSchema = z.object({
  id: z.uuid(),
  date: isoDate,
  /** Jméno dalšího seznamu. null = hlavní. */
  list: z.string().max(40).nullable(),
  store: z.string().max(60).nullable(),
  /** Kolik člověk opravdu zaplatil. null = neuvedeno. */
  total: z.number().min(0).max(1_000_000).nullable(),
  items: z.array(listItemSchema.pick({ name: true, category: true, quantity: true, uses: true, price: true }).extend({
    /** false = na seznamu byla, ale nikdo ji neodškrtl. Ukazuje se zvlášť a ceny ani počty neovlivní. */
    bought: z.boolean().default(true),
    /** Která položka seznamu to byla, aby šla dodatečně označit za koupenou. */
    id: z.uuid().optional(),
  })).min(1).max(500),
});
export type Purchase = z.infer<typeof purchaseSchema>;
export type PurchasedItem = Purchase["items"][number];

export const userDataSchema = z.object({
  profile: profileSchema,
  health: healthSchema.nullable(),
  items: z.array(listItemSchema).max(MAX_ITEMS_TOTAL),
  lists: z.array(userListSchema).max(MAX_LISTS).default([]),
});
export type UserData = z.infer<typeof userDataSchema>;

export const emptyUserData: UserData = { profile: emptyProfile, health: null, items: [], lists: [] };

export function hasUserData({ profile, health, items, lists }: UserData): boolean {
  return health !== null || items.length > 0 || lists.length > 0 || JSON.stringify(profile) !== JSON.stringify(emptyProfile);
}
