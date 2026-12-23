import { normalizeText } from "./matching";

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
} as const satisfies Record<string, readonly string[]>;

export type IngredientId = keyof typeof ingredients;
export const ingredientIds = Object.keys(ingredients) as IngredientId[];
export const isIngredientId = (value: string): value is IngredientId => Object.hasOwn(ingredients, value);

/** Jídla, u kterých je hlavní surovina jednoznačná. Odvození uživatel vždy potvrzuje. */
const dishes: Partial<Record<IngredientId, readonly string[]>> = {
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
  return index.get(normalizeText(text).replace(/\s+/g, " ")) ?? { type: "unknown" };
}
