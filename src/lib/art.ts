import type { artNames } from "./art-names";
import { ingredientInfo, matchFood, type IngredientId } from "./foods";
import { findRecipe, type RawLine, type RecipeId } from "./recipes";
import type { Category } from "./schemas";
import { normalizeText } from "./text";

export type ArtName = (typeof artNames)[number];

/** Obrázek jen tam, kde sedí. Zbytek dostane ikonu oddělení, ne obrázek něčeho jiného. */
const ofIngredient: Partial<Record<IngredientId, ArtName>> = {
  dill: "bylinky", coriander: "bylinky", basil: "bylinky", bellPepper: "paprika", onion: "cibule", garlic: "cesnek", mushroom: "houby",
  tomato: "rajce", cabbage: "zeli", broccoli: "brokolice", potato: "brambory", celeriac: "celer", zucchini: "cukety", carrot: "mrkev",
  parsleyRoot: "petrzel", cucumber: "okurka", blueberry: "boruvky", strawberry: "jahody", lemon: "citron",
  chickpea: "lustenina", lentil: "lustenina", bean: "lustenina", pea: "lustenina", rice: "ryze", pasta: "testoviny", flour: "mouka",
  breadcrumbs: "strouhanka", sugar: "cukr", oil: "olej", cannedTomato: "konzerva", coconutMilk: "konzerva",
  cranberry: "sklenice", mustard: "sklenice", curryPaste: "sklenice", tahini: "sklenice", olive: "sklenice",
  paprikaSpice: "koreni", marjoram: "koreni", caraway: "koreni", allspice: "koreni", peppercorn: "koreni", bayLeaf: "bobkovy",
  hazelnut: "orechy", peanut: "orechy", bread: "chleba", dumplings: "knedlik",
  beef: "hovezi", pork: "veprove", chicken: "kure", mince: "mlete", fish: "ryba", salmon: "ryba",
  milk: "mleko", cream: "smetana", butter: "maslo", hardCheese: "syr", blueCheese: "syr", egg: "vejce",
};

const ofRecipe: Record<RecipeId, ArtName> = {
  svickova: "svickova", goulash: "gulas", schnitzel: "rizek", dillSauce: "koprovka", paprikash: "paprikas", bolognese: "spagety",
  lentils: "cocka", garlicSoup: "cesnecka", kulajda: "kulajda", risotto: "rizoto", curry: "kari", chiliConCarne: "chilli",
  hummus: "hummus", tofuStirFry: "tofu", salmonPotatoes: "losos", pancakes: "livance",
};

/** Běžné nákupy mimo slovník surovin: slova bez diakritiky, obrázek a oddělení. */
const goods: [words: string, art: ArtName | null, category: Category][] = [
  ["jogurt jogurty yogurt yoghurt skyr tvaroh kefir", "jogurt", "dairy"],
  ["eidam gouda ementaler mozzarella hermelin cedar camembert feta balkan", "syr", "dairy"],
  ["parky parek klobasa klobasy sausage sausages", "parek", "dairy"],
  ["sunka salam slanina ham bacon", "sunka", "dairy"],
  ["rohlik rohliky houska housky bageta croissant roll rolls", "rohlik", "bakery"],
  ["jablko jablka apple apples", "ovoce", "produce"],
  ["banan banany banana bananas", "banan", "produce"],
  ["mandarinka mandarinky pomeranc pomerance orange oranges mandarin", "mandarinka", "produce"],
  ["hrozny hrozen grapes", "hrozny", "produce"],
  ["hruska hrusky kiwi mango ananas meloun broskev broskve merunky svestky tresne maliny salat rukola redkvicky porek pear lettuce ovoce zelenina fruit vegetables", null, "produce"],
  ["kava coffee", "kava", "drinks"],
  ["caj caje tea", "caj", "drinks"],
  ["voda mineralka water", "voda", "drinks"],
  ["dzus dzusy juice", "dzus", "drinks"],
  ["pivo piva beer", "pivo", "drinks"],
  ["vino wine prosecco", "vino", "drinks"],
  ["limonada kofola cola sirup lemonade soda", null, "drinks"],
  ["cokolada cokolady chocolate", "cokolada", "snacks"],
  ["chipsy bramburky chips crisps", "chipsy", "snacks"],
  ["susenky susenka cookies biscuits", "susenky", "snacks"],
  ["orechy orisky nuts", "orechy", "snacks"],
  ["bonbony tycinka tycinky popcorn krekry sweets", null, "snacks"],
  ["konzerva konzervy tunak tuna", "konzerva", "pantry"],
  ["med dzem marmelada kecup majoneza honey jam ketchup", "sklenice", "pantry"],
  ["koreni skorice spice spices", "koreni", "pantry"],
  ["sul salt", "sul", "pantry"],
  ["ocet vlocky musli drozdi oats", null, "pantry"],
  ["pizza", "pizza", "other"],
  ["zmrzlina mrazena mrazeny ice", "mrazene", "other"],
  ["prasek gel detergent avivaz", "praci", "household"],
  ["papir uterky", "papir", "household"],
  ["sampon shampoo kondicioner", "sampon", "household"],
  ["mydlo soap", "mydlo", "household"],
  ["pasta-zubni kartacek toothpaste toothbrush", "zuby", "household"],
  ["houbicka houbicky sponge sponges", "houbicka", "household"],
  ["jar cistic savo cleaner", "cistic", "household"],
  ["pytle sacky bags", "pytle", "household"],
  ["pleny plenky nappies diapers", "pleny", "household"],
  ["zarovka zarovky bulb bulbs", "zarovka", "household"],
  ["baterie baterky batteries", "baterie", "household"],
  ["ubrousky kapesniky alobal svicky deodorant tissues foil", null, "household"],
  ["kvetina kvetiny kytka kytice flowers", "kvetina", "other"],
  ["granule kapsicky krmivo stelivo kibble", "zvire", "other"],
  ["sluchatka headphones earphones", "sluchatka", "other"],
];
const byWord = new Map(goods.flatMap(([words, art, category]) => words.split(" ").map((w) => [w, { art, category }] as const)));

/** Slova, která samotná znamenají něco jiného než ve spojení. */
const phrases: [RegExp, { art: ArtName | null; category: Category }][] = [
  [/zubni past|toothpaste/, { art: "zuby", category: "household" }],
  [/sprchov\S* gel|shower gel/, { art: "sampon", category: "household" }],
  [/toaletni\S* papir|kuchynsk\S* uterk|toilet paper|paper towel/, { art: "papir", category: "household" }],
  [/pecici\S* papir|baking paper|balici\S* papir/, { art: null, category: "household" }],
  [/ovesn\S* (napoj|mleko)|oat (drink|milk)/, { art: "oves", category: "drinks" }],
  [/(listov|kynut|line|plundrov)\S* test/, { art: null, category: "dairy" }],
  [/(kypric|do peciva|pudink)|baking powder/, { art: null, category: "pantry" }],
  [/(pro psy|pro kocky|kocic|psi )/, { art: "zvire", category: "other" }],
];

type Known = { art: ArtName | null; category: Category };

function lookUp(name: string): Known | null {
  const text = normalizeText(name);
  const phrase = phrases.find(([pattern]) => pattern.test(text));
  if (phrase) return phrase[1];
  const food = (part: string): Known | null => {
    const match = matchFood(part);
    return match.type === "ingredient" ? { art: ofIngredient[match.id] ?? null, category: ingredientInfo(match.id).category } : null;
  };
  const whole = food(text);
  if (whole) return whole;
  // Jedno slovo musí sedět celé. "Máslové sušenky" tak nejsou máslo.
  for (const word of text.split(/[^\p{L}\p{N}-]+/u)) {
    const known = byWord.get(word) ?? food(word);
    if (known) return known;
  }
  return null;
}

export const artFor = (name: string): ArtName | null => lookUp(name)?.art ?? null;
/** Oddělení podle názvu, null = nepoznali jsme ho. */
export const categoryFor = (name: string): Category | null => lookUp(name)?.category ?? null;
export const recipeArt = (id: RecipeId): ArtName => ofRecipe[id];
/** Obrázek jídla podle názvu, jen pro jídla, která známe. */
export function dishArt(name: string): ArtName | null {
  const recipe = findRecipe(name);
  return recipe && ofRecipe[recipe];
}

/** Obrázek jídla. Jídlo, které nakreslené nemáme, zastoupí surovina, které je v něm nejvíc. */
export function plateArt(name: string, raw: RawLine[]): ArtName | null {
  const amount = (l: RawLine) => (l.unit === "pcs" ? 0 : (l.perPerson ?? 0));
  return dishArt(name) ?? [...raw].sort((a, b) => amount(b) - amount(a)).map((l) => artFor(l.name)).find(Boolean) ?? null;
}
