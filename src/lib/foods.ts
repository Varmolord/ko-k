import type { Allergen, Category } from "./schemas";
import { normalizeText } from "./text";

/**
 * Slovník surovin. Klíče jsou shodné s `ingredients` u produktů a mají překlad
 * v messages/*.json pod "foods". Ke každé patří tvary, které lidé píšou.
 */
export const ingredients = {
  dill: ["kopr", "dill"],
  bellPepper: ["paprikový lusk", "čerstvá paprika", "kapie", "bell pepper", "sweet pepper", "capsicum"],
  paprikaSpice: ["mletá paprika", "sladká paprika", "uzená paprika", "ground paprika", "smoked paprika"],
  onion: ["cibule", "onion", "onions"],
  garlic: ["česnek", "garlic"],
  mushroom: ["houby", "houba", "žampiony", "mushroom", "mushrooms"],
  spinach: ["špenát", "spinach"],
  fish: ["ryby", "ryba", "fish"],
  liver: ["játra", "liver"],
  tripe: ["dršťky", "tripe"],
  tomato: ["rajče", "rajčata", "tomato", "tomatoes"],
  chickpea: ["cizrna", "chickpea", "chickpeas"],
  lentil: ["čočka", "lentil", "lentils"],
  pea: ["hrách", "hrášek", "pea", "peas"],
  bean: ["fazole", "bean", "beans"],
  cabbage: ["zelí", "cabbage"],
  cauliflower: ["květák", "cauliflower"],
  broccoli: ["brokolice", "broccoli"],
  potato: ["brambory", "brambora", "potato", "potatoes"],
  beetroot: ["červená řepa", "řepa", "beetroot", "beet"],
  celeriac: ["celer", "celeriac", "celery"],
  eggplant: ["lilek", "aubergine", "eggplant"],
  zucchini: ["cuketa", "courgette", "zucchini"],
  avocado: ["avokádo", "avocado"],
  olive: ["olivy", "oliva", "olive", "olives"],
  ginger: ["zázvor", "ginger"],
  chili: ["chilli", "chili", "čili", "feferonky"],
  coriander: ["koriandr", "coriander", "cilantro"],
  basil: ["bazalka", "basil"],
  blueCheese: ["niva", "plísňový sýr", "blue cheese"],
  milk: ["mléko", "milk"],
  egg: ["vejce", "vajíčka", "egg", "eggs"],
  coconut: ["kokos", "coconut"],
  cocoa: ["kakao", "cocoa"],
  caramel: ["karamel", "caramel"],
  hazelnut: ["lískové ořechy", "hazelnut", "hazelnuts"],
  blueberry: ["borůvky", "borůvka", "blueberry", "blueberries"],
  strawberry: ["jahody", "jahoda", "strawberry", "strawberries"],
  lemon: ["citron", "citrón", "lemon"],
  elderflower: ["bezový květ", "bezinka", "elderflower"],
  beef: ["hovězí maso", "hovězí", "beef"],
  pork: ["vepřové maso", "vepřové", "pork"],
  chicken: ["kuřecí maso", "kuřecí", "kuře", "chicken"],
  mince: ["mleté maso", "mince", "minced meat"],
  salmon: ["losos", "salmon"],
  tofu: ["tofu"],
  cream: ["smetana", "cream"],
  butter: ["máslo", "butter"],
  hardCheese: ["tvrdý sýr", "parmazán", "sýr", "hard cheese", "cheese"],
  flour: ["hladká mouka", "mouka", "flour"],
  breadcrumbs: ["strouhanka", "breadcrumbs"],
  dumplings: ["houskový knedlík", "knedlíky", "knedlík", "bread dumplings"],
  bread: ["chléb", "chleba", "bread"],
  pasta: ["těstoviny", "pasta"],
  rice: ["rýže", "rice"],
  carrot: ["mrkev", "carrot", "carrots"],
  parsleyRoot: ["petržel", "parsley root"],
  cucumber: ["okurka", "cucumber"],
  cannedTomato: ["krájená rajčata", "rajčata v plechovce", "chopped tomatoes"],
  cranberry: ["brusinky", "cranberries"],
  mustard: ["hořčice", "mustard"],
  stock: ["vývar", "bujón", "stock"],
  soySauce: ["sójová omáčka", "soy sauce"],
  coconutMilk: ["kokosové mléko", "coconut milk"],
  curryPaste: ["kari pasta", "curry paste"],
  tahini: ["sezamová pasta", "tahini"],
  marjoram: ["majoránka", "marjoram"],
  caraway: ["kmín", "caraway"],
  bayLeaf: ["bobkový list", "bobkové listy", "bay leaf", "bay leaves"],
  allspice: ["nové koření", "allspice"],
  peppercorn: ["celý pepř", "kuličky pepře", "whole peppercorns", "peppercorns"],
  sugar: ["cukr", "sugar"],
  vinegar: ["ocet", "vinegar"],
  oil: ["olej", "oil"],
  peanut: ["arašídy", "peanuts"],
  corn: ["kukuřice", "corn"],
  mango: ["mango"],
} as const satisfies Record<string, readonly string[]>;

export type IngredientId = keyof typeof ingredients;
export const ingredientIds = Object.keys(ingredients) as IngredientId[];
export const isIngredientId = (value: string): value is IngredientId => Object.hasOwn(ingredients, value);

/** Jídla, u kterých je hlavní surovina jednoznačná. Odvození uživatel vždy potvrzuje. */
const dishes: Partial<Record<IngredientId, readonly string[]>> = {
  beef: ["guláš", "gulash", "goulash"],
  dill: ["koprovka", "koprová omáčka", "koprová polévka", "kulajda", "dill sauce"],
  bellPepper: ["plněná paprika", "plněné papriky", "stuffed peppers"],
  tomato: ["rajská", "rajská omáčka", "rajská polévka", "rajčatová polévka", "gazpacho", "tomato soup", "tomato sauce"],
  lentil: ["čočkovka", "čočková polévka", "čočka na kyselo", "lentil soup"],
  pea: ["hrachovka", "hrachová polévka", "hrachová kaše", "pea soup"],
  bean: ["fazolovka", "fazolová polévka", "bean soup"],
  cabbage: ["zelňačka", "zelná polévka", "sauerkraut", "kimchi", "cabbage soup"],
  garlic: ["česnečka", "česneková polévka", "garlic soup"],
  onion: ["cibulačka", "cibulová polévka", "onion soup"],
  potato: ["bramboračka", "bramborák", "bramboráky", "bramborová kaše", "mashed potatoes"],
  mushroom: ["smaženice", "houbová omáčka", "houbová polévka", "kuba", "mushroom soup"],
  tripe: ["dršťková", "dršťková polévka", "dršťkovka", "tripe soup"],
  cauliflower: ["smažený květák", "květáková polévka"],
  broccoli: ["brokolicová polévka", "broccoli soup"],
  chickpea: ["hummus", "falafel"],
  avocado: ["guacamole"],
};

/** Slova s více významy. Aplikace se musí zeptat, ne hádat. */
const ambiguous: Record<string, readonly IngredientId[]> = {
  paprika: ["bellPepper", "paprikaSpice"],
  papriky: ["bellPepper", "paprikaSpice"],
  pepper: ["bellPepper", "chili"],
  peppers: ["bellPepper", "chili"],
};

export type FoodMatch =
  | { type: "ingredient"; id: IngredientId }
  | { type: "dish"; id: IngredientId }
  | { type: "ambiguous"; options: readonly IngredientId[] }
  | { type: "unknown" };

const index = new Map<string, FoodMatch>();
for (const id of ingredientIds) {
  for (const word of ingredients[id]) index.set(normalizeText(word), { type: "ingredient", id });
  for (const word of dishes[id] ?? []) index.set(normalizeText(word), { type: "dish", id });
}
for (const [word, options] of Object.entries(ambiguous)) index.set(normalizeText(word), { type: "ambiguous", options });

export function matchFood(text: string): FoodMatch {
  return index.get(normalizeText(text)) ?? { type: "unknown" };
}

type Info = { category: Category; allergens?: readonly Allergen[] };

/** Kde surovinu v obchodě hledat a jaké alergeny běžně obsahuje. */
const details: Partial<Record<IngredientId, Info>> = {
  fish: { category: "dairy", allergens: ["fish"] },
  salmon: { category: "dairy", allergens: ["fish"] },
  beef: { category: "dairy" }, pork: { category: "dairy" }, chicken: { category: "dairy" }, mince: { category: "dairy" },
  liver: { category: "dairy" }, tripe: { category: "dairy" },
  tofu: { category: "dairy", allergens: ["soy"] },
  milk: { category: "dairy", allergens: ["milk"] },
  cream: { category: "dairy", allergens: ["milk"] },
  butter: { category: "dairy", allergens: ["milk"] },
  hardCheese: { category: "dairy", allergens: ["milk"] },
  blueCheese: { category: "dairy", allergens: ["milk"] },
  egg: { category: "dairy", allergens: ["eggs"] },
  bread: { category: "bakery", allergens: ["gluten"] },
  dumplings: { category: "bakery", allergens: ["gluten", "eggs", "milk"] },
  breadcrumbs: { category: "pantry", allergens: ["gluten"] },
  flour: { category: "pantry", allergens: ["gluten"] },
  pasta: { category: "pantry", allergens: ["gluten"] },
  mustard: { category: "pantry", allergens: ["mustard"] },
  stock: { category: "pantry", allergens: ["celery"] },
  soySauce: { category: "pantry", allergens: ["soy", "gluten"] },
  curryPaste: { category: "pantry", allergens: ["crustaceans"] },
  tahini: { category: "pantry", allergens: ["sesame"] },
  hazelnut: { category: "pantry", allergens: ["nuts"] },
  peanut: { category: "pantry", allergens: ["peanuts"] },
  celeriac: { category: "produce", allergens: ["celery"] },
  rice: { category: "pantry" }, lentil: { category: "pantry" }, chickpea: { category: "pantry" }, bean: { category: "pantry" }, pea: { category: "pantry" },
  cannedTomato: { category: "pantry" }, cranberry: { category: "pantry" }, coconutMilk: { category: "pantry" }, coconut: { category: "pantry" },
  marjoram: { category: "pantry" }, caraway: { category: "pantry" }, bayLeaf: { category: "pantry" }, allspice: { category: "pantry" }, peppercorn: { category: "pantry" }, paprikaSpice: { category: "pantry" }, sugar: { category: "pantry" },
  vinegar: { category: "pantry" }, oil: { category: "pantry" }, cocoa: { category: "pantry" }, caramel: { category: "pantry" }, olive: { category: "pantry" },
};

/** Suroviny bez vlastního záznamu jsou čerstvé ovoce a zelenina. */
export function ingredientInfo(id: IngredientId): Required<Info> {
  const { category, allergens = [] } = details[id] ?? { category: "produce" as const };
  return { category, allergens };
}
