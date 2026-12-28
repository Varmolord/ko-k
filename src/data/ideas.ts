import { z } from "zod";
import { foodIdeaSchema } from "@/lib/schemas";

const all = ["vegetarian", "vegan", "glutenFree", "lactoseFree"];
const milky = ["vegetarian", "glutenFree"];

/**
 * Obecné tipy na potraviny, ne konkrétní výrobky: nemají cenu ani obchod.
 * Alergeny jsou ty, které takové jídlo obvykle obsahuje, null = neuvedeno.
 */
export const foodIdeas = z.array(foodIdeaSchema).parse([
  { id: "skyr", category: "dairy", pack: { shape: "tub", color: "#5a4fa3", accent: "#e9e4ff" }, cravings: ["sweet", "light"], tastes: { sweet: 2, sour: 3 }, ingredients: ["milk", "blueberry"], allergens: ["milk"], suitableFor: milky },
  { id: "chickpeas", category: "snacks", pack: { shape: "bag", color: "#d9661f", accent: "#ffe9c7" }, cravings: ["salty", "spicy"], tastes: { salty: 3, spicy: 4 }, ingredients: ["chickpea", "chili"], allergens: [], suitableFor: all },
  { id: "kimchi", category: "pantry", pack: { shape: "jar", color: "#c5301f", accent: "#fff4e4" }, cravings: ["spicy", "light"], tastes: { spicy: 4, sour: 3, umami: 3 }, ingredients: ["cabbage", "chili"], allergens: ["fish"], suitableFor: ["glutenFree", "lactoseFree"] },
  { id: "gingerade", category: "drinks", pack: { shape: "bottle", color: "#e8b02c", accent: "#fffbe6" }, cravings: ["drink", "spicy"], tastes: { sweet: 2, sour: 2, spicy: 2 }, ingredients: ["ginger", "lemon"], allergens: [], suitableFor: all },
  { id: "chocolate", category: "snacks", pack: { shape: "bar", color: "#4a2a20", accent: "#f2c9a1" }, cravings: ["sweet"], tastes: { sweet: 2, bitter: 4 }, ingredients: ["cocoa"], allergens: ["milk", "soy"], suitableFor: milky },
  { id: "pralines", category: "snacks", pack: { shape: "bag", color: "#a8662b", accent: "#ffeacb" }, cravings: ["sweet"], tastes: { sweet: 5 }, ingredients: ["hazelnut", "caramel"], allergens: ["nuts", "milk"], suitableFor: milky },
  { id: "driedMango", category: "snacks", pack: { shape: "bag", color: "#e39a1d", accent: "#fff3cf" }, cravings: ["sweet", "light"], tastes: { sweet: 4, sour: 1 }, ingredients: ["mango"], allergens: ["sulphites"], suitableFor: all },
  { id: "peanutButter", category: "pantry", pack: { shape: "jar", color: "#b9772e", accent: "#ffeecd" }, cravings: ["sweet", "salty"], tastes: { sweet: 2, salty: 2, umami: 1 }, ingredients: ["peanut"], allergens: ["peanuts"], suitableFor: all },
  { id: "olives", category: "pantry", pack: { shape: "jar", color: "#66752b", accent: "#f4f6d8" }, cravings: ["salty", "light"], tastes: { salty: 4, bitter: 2, umami: 2 }, ingredients: ["olive"], allergens: null, suitableFor: null },
  { id: "pickles", category: "pantry", pack: { shape: "jar", color: "#4d7a3a", accent: "#eefbdc" }, cravings: ["salty", "light"], tastes: { sour: 4, salty: 3 }, ingredients: ["cucumber", "dill"], allergens: ["mustard"], suitableFor: all },
  { id: "hummus", category: "dairy", pack: { shape: "tub", color: "#c9973a", accent: "#fff6de" }, cravings: ["salty", "light"], tastes: { salty: 2, umami: 2 }, ingredients: ["chickpea", "tahini"], allergens: ["sesame"], suitableFor: all },
  { id: "cornChips", category: "snacks", pack: { shape: "bag", color: "#cf4326", accent: "#ffe3a8" }, cravings: ["salty", "spicy"], tastes: { salty: 4, spicy: 3 }, ingredients: ["corn", "chili"], allergens: null, suitableFor: null },
  { id: "soup", category: "pantry", pack: { shape: "carton", color: "#d2402f", accent: "#ffe7d6" }, cravings: ["salty", "light"], tastes: { umami: 4, salty: 2, sour: 1 }, ingredients: ["tomato", "basil"], allergens: ["celery"], suitableFor: all },
  { id: "elderflower", category: "drinks", pack: { shape: "bottle", color: "#7fb08a", accent: "#f6fff0" }, cravings: ["drink", "sweet"], tastes: { sweet: 3, sour: 1 }, ingredients: ["elderflower"], allergens: [], suitableFor: all },
  { id: "kefir", category: "dairy", pack: { shape: "carton", color: "#3b7fb5", accent: "#eaf5ff" }, cravings: ["drink", "light"], tastes: { sour: 4 }, ingredients: ["milk"], allergens: ["milk"], suitableFor: milky },
  { id: "icedTea", category: "drinks", pack: { shape: "bottle", color: "#a5562b", accent: "#ffe9d2" }, cravings: ["drink", "sweet"], tastes: { sweet: 3, bitter: 1 }, ingredients: ["lemon"], allergens: [], suitableFor: all },
  { id: "dillSpread", category: "dairy", pack: { shape: "tub", color: "#3f8a5b", accent: "#eafff0" }, cravings: ["salty"], tastes: { salty: 2, sour: 2 }, ingredients: ["milk", "dill"], allergens: ["milk"], suitableFor: milky },
]);
