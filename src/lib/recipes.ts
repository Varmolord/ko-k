import { ingredientInfo, ingredients, matchFood, type IngredientId } from "./foods";
import { allergensInText, dietConflicts } from "./allergens";
import type { Allergen, Category, Diet, Health, Profile } from "./schemas";
import { dietWords, hiddenAllergens } from "./hidden-allergens";
import { normalizeText } from "./text";

export type Unit = "g" | "ml" | "pcs";
type Line = readonly [IngredientId, number, Unit];

/** Vestavěné recepty: množství na jednu osobu. Fungují bez AI a vždy stejně. */
const recipes = {
  svickova: { words: ["svíčková", "svíčková na smetaně", "svickova"], lines: [["beef", 180, "g"], ["dumplings", 150, "g"], ["cream", 80, "ml"], ["carrot", 60, "g"], ["celeriac", 50, "g"], ["parsleyRoot", 40, "g"], ["onion", 40, "g"], ["butter", 15, "g"], ["flour", 10, "g"], ["mustard", 5, "g"], ["cranberry", 15, "g"], ["lemon", 0.25, "pcs"], ["bayLeaf", 0.5, "pcs"], ["allspice", 1, "pcs"], ["peppercorn", 1, "pcs"]] },
  goulash: { words: ["guláš", "hovězí guláš", "goulash", "gulash"], lines: [["beef", 200, "g"], ["onion", 150, "g"], ["paprikaSpice", 4, "g"], ["garlic", 5, "g"], ["marjoram", 1, "g"], ["caraway", 1, "g"], ["oil", 10, "ml"], ["bread", 100, "g"]] },
  schnitzel: { words: ["řízek", "řízky", "smažený řízek", "schnitzel"], lines: [["pork", 150, "g"], ["potato", 300, "g"], ["flour", 20, "g"], ["egg", 0.5, "pcs"], ["breadcrumbs", 40, "g"], ["oil", 60, "ml"], ["lemon", 0.25, "pcs"]] },
  dillSauce: { words: ["koprovka", "koprová omáčka", "dill sauce"], lines: [["milk", 200, "ml"], ["cream", 60, "ml"], ["dill", 10, "g"], ["flour", 15, "g"], ["butter", 15, "g"], ["egg", 2, "pcs"], ["potato", 250, "g"], ["vinegar", 5, "ml"]] },
  paprikash: { words: ["kuře na paprice", "kuřecí paprikáš", "chicken paprikash"], lines: [["chicken", 180, "g"], ["cream", 90, "ml"], ["onion", 60, "g"], ["paprikaSpice", 4, "g"], ["flour", 8, "g"], ["butter", 10, "g"], ["pasta", 90, "g"]] },
  bolognese: { words: ["boloňské špagety", "špagety", "špagety bolognese", "spaghetti bolognese", "bolognese"], lines: [["pasta", 100, "g"], ["mince", 120, "g"], ["cannedTomato", 130, "g"], ["onion", 40, "g"], ["carrot", 30, "g"], ["garlic", 5, "g"], ["oil", 10, "ml"], ["hardCheese", 15, "g"]] },
  lentils: { words: ["čočka na kyselo", "čočka s vejcem", "sour lentils"], lines: [["lentil", 90, "g"], ["egg", 1, "pcs"], ["onion", 40, "g"], ["flour", 8, "g"], ["oil", 10, "ml"], ["vinegar", 5, "ml"], ["bread", 60, "g"]] },
  garlicSoup: { words: ["česnečka", "česneková polévka", "garlic soup"], lines: [["garlic", 10, "g"], ["potato", 150, "g"], ["stock", 300, "ml"], ["bread", 60, "g"], ["hardCheese", 30, "g"], ["marjoram", 1, "g"]] },
  kulajda: { words: ["kulajda"], lines: [["potato", 150, "g"], ["mushroom", 50, "g"], ["cream", 100, "ml"], ["egg", 1, "pcs"], ["dill", 8, "g"], ["flour", 10, "g"], ["vinegar", 5, "ml"], ["bayLeaf", 0.5, "pcs"], ["allspice", 1, "pcs"]] },
  risotto: { words: ["houbové rizoto", "rizoto", "mushroom risotto", "risotto"], lines: [["rice", 80, "g"], ["mushroom", 80, "g"], ["stock", 250, "ml"], ["onion", 30, "g"], ["butter", 15, "g"], ["hardCheese", 20, "g"]] },
  curry: { words: ["kuřecí kari", "kari", "chicken curry", "curry"], lines: [["chicken", 150, "g"], ["coconutMilk", 130, "ml"], ["curryPaste", 15, "g"], ["rice", 80, "g"], ["bellPepper", 0.5, "pcs"], ["onion", 40, "g"]] },
  chiliConCarne: { words: ["chilli con carne", "chili con carne"], lines: [["mince", 120, "g"], ["bean", 100, "g"], ["cannedTomato", 130, "g"], ["onion", 40, "g"], ["garlic", 5, "g"], ["chili", 3, "g"], ["rice", 80, "g"]] },
  hummus: { words: ["hummus", "humus"], lines: [["chickpea", 120, "g"], ["tahini", 20, "g"], ["lemon", 0.25, "pcs"], ["garlic", 3, "g"], ["cucumber", 0.25, "pcs"], ["bread", 80, "g"]] },
  tofuStirFry: { words: ["tofu se zeleninou", "smažené tofu", "tofu stir-fry"], lines: [["tofu", 120, "g"], ["broccoli", 100, "g"], ["carrot", 50, "g"], ["ginger", 5, "g"], ["soySauce", 15, "ml"], ["rice", 80, "g"]] },
  salmonPotatoes: { words: ["losos s bramborem", "pečený losos", "salmon with potatoes"], lines: [["salmon", 150, "g"], ["potato", 250, "g"], ["broccoli", 120, "g"], ["butter", 15, "g"], ["lemon", 0.25, "pcs"]] },
  pancakes: { words: ["lívance", "lívance s borůvkami", "palačinky", "pancakes"], lines: [["flour", 70, "g"], ["milk", 120, "ml"], ["egg", 0.5, "pcs"], ["sugar", 10, "g"], ["butter", 10, "g"], ["blueberry", 60, "g"]] },
} as const satisfies Record<string, { words: readonly string[]; lines: readonly Line[] }>;

export type RecipeId = keyof typeof recipes;
export const recipeIds = Object.keys(recipes) as RecipeId[];
export const recipeIngredients = (id: RecipeId): IngredientId[] => recipes[id].lines.map(([i]) => i);

const byWord = new Map<string, RecipeId>();
for (const id of recipeIds) for (const word of recipes[id].words) byWord.set(normalizeText(word), id);
export const findRecipe = (text: string): RecipeId | null => byWord.get(normalizeText(text)) ?? null;

/** "svíčková pro 4" → jídlo a počet osob. */
export function parseDish(text: string): { dish: string; persons: number | null } {
  const match = /^(.*?)[\s,]+(?:pro|for)\s+(\d{1,2})(?:\s+\p{L}+)?\s*$/iu.exec(text.trim());
  const persons = match ? Number(match[2]) : null;
  return match?.[1] && persons && persons <= 20 ? { dish: match[1].trim(), persons } : { dish: text.trim(), persons: null };
}

/** Zaokrouhlí nahoru na množství, které dává smysl koupit. */
export function shoppingAmount(value: number, unit: Unit): number {
  if (unit === "pcs") return Math.max(1, Math.ceil(value));
  const step = value < 20 ? 1 : value < 100 ? 5 : value < 500 ? 10 : 50;
  return Math.max(1, Math.ceil(value / step) * step);
}

export type ShoppingLine = {
  key: string;
  /** Surovina ze slovníku, nebo null u názvu od AI. */
  ingredient: IngredientId | null;
  name: string;
  /** Přesná potřeba, `amount` je zaokrouhlená na nákup. null = recept množství neuvádí nebo ho nejde převést. */
  need: number | null;
  amount: number | null;
  unit: Unit;
  category: Category;
  /** Důvody, proč surovinu nejde přidat. Tvrdý zákaz. */
  allergens: Allergen[];
  diets: Diet[];
  disliked: boolean;
  /** Množství slovy receptu, například "2 lžíce". */
  note: string | null;
};

export type RawLine = {
  ingredient: IngredientId | null; name: string; perPerson: number | null; unit: Unit; category: Category; allergens: readonly Allergen[]; note?: string | null;
  /** Celý řádek z receptu, když je v něm víc než název. */
  text?: string;
};

export function recipeLines(id: RecipeId): RawLine[] {
  return recipes[id].lines.map(([ingredient, perPerson, unit]) => ({
    ingredient, name: ingredients[ingredient][0], perPerson, unit, ...ingredientInfo(ingredient),
  }));
}

/** Recepty počítají česnek na stroužky, obchod na palice. Stroužek má zhruba 5 g. */
export function clovesToGrams<T extends { name: string; perPerson: number | null; unit: Unit }>(line: T): T {
  return line.perPerson !== null && line.unit === "pcs" && /^(cesnek|strouzk\S* cesnek|garlic)/.test(normalizeText(line.name)) ? { ...line, perPerson: line.perPerson * 5, unit: "g" } : line;
}

/** Z receptu udělá nákup pro daný počet lidí a označí, co uživatel jíst nesmí nebo nechce. */
export function buildShopping(
  raw: RawLine[],
  persons: number,
  profile: Pick<Profile, "dislikes">,
  health: Pick<Health, "allergies" | "diets"> | null,
): ShoppingLine[] {
  const dislikedIds = new Set(profile.dislikes.flatMap((d) => (d.ingredient ? [d.ingredient] : [])));
  const dislikedNames = new Set(profile.dislikes.map((d) => normalizeText(d.label)));
  /** "Červená cibule" patří k "nemám rád cibuli", i když ji slovník nezná. */
  const dislikedPart = (name: string) => {
    const words = normalizeText(name).split(/[^\p{L}\p{N}]+/u);
    return words.some((w) => {
      const match = matchFood(w);
      return dislikedNames.has(w) || (match.type === "ingredient" && dislikedIds.has(match.id));
    });
  };
  return raw.map((line, i) => {
    const words = `${line.name}, ${line.text ?? ""}`;
    const contains = [...new Set([...line.allergens, ...allergensInText(words), ...hiddenAllergens(words)])];
    const need = line.perPerson === null ? null : line.perPerson * persons;
    return {
      key: `${i}-${line.name}`,
      ingredient: line.ingredient,
      name: line.name,
      need,
      amount: need === null ? null : shoppingAmount(need, line.unit),
      unit: line.unit,
      category: line.category,
      allergens: contains.filter((a) => health?.allergies.includes(a)),
      diets: dietConflicts(dietWords(words), contains).filter((d) => health?.diets.includes(d)),
      disliked: (line.ingredient !== null && dislikedIds.has(line.ingredient)) || dislikedNames.has(normalizeText(line.name)) || (line.ingredient === null && dislikedPart(line.name)),
      note: line.note ?? null,
    };
  });
}
