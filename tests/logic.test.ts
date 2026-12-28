import { describe, expect, it } from "vitest";
import { foodIdeas } from "@/data/ideas";
import { sampleComparisons } from "@/data/samples";
import { allergensInText, dietConflicts } from "@/lib/allergens";
import { couponStatus, sortByReliability } from "@/lib/coupons";
import { addDays, daysBetween, todayInPrague } from "@/lib/dates";
import { recommend } from "@/lib/matching";
import { discountPercent, unitPrice } from "@/lib/pricing";
import { ingredientIds, ingredientInfo, ingredients, matchFood } from "@/lib/foods";
import { buildShopping, clovesToGrams, findRecipe, parseDish, recipeIds, recipeLines, shoppingAmount } from "@/lib/recipes";
import { normalizeText } from "@/lib/text";
import cs from "../messages/cs.json";
import { safePath } from "@/lib/safe-path";
import { emptyProfile, emptyUserData, hasUserData, profileSchema, type ComparedProduct, type Health, type Profile, type PublicCoupon } from "@/lib/schemas";
import { numbersInText, unsupportedNumbers } from "@/lib/explain";
import { compare, findAlternatives, prosAndCons } from "@/lib/scoring";

describe("ceny", () => {
  it("počítá cenu za kilo a litr", () => {
    expect(unitPrice(24.9, { value: 140, unit: "g" })?.value).toBeCloseTo(177.86, 2);
    expect(unitPrice(30, { value: 750, unit: "ml" })).toEqual({ value: 40, per: "l" });
  });
  it("neznámý údaj neodhaduje", () => {
    expect(unitPrice(null, { value: 1, unit: "g" })).toBeNull();
    expect(unitPrice(10, null)).toBeNull();
    expect(discountPercent(10, null)).toBeNull();
  });
  it("zdražení není sleva", () => {
    expect(discountPercent(75, 100)).toBe(25);
    expect(discountPercent(100, 75)).toBeNull();
    expect(discountPercent(100, 100)).toBeNull();
  });
});

const profile: Profile = {
  ...emptyProfile,
  tastes: { salty: 3, umami: 4, spicy: 5 },
  likes: [{ label: "cizrna", kind: "ingredient", ingredient: "chickpea" }],
  dislikes: [{ label: "koprovka", kind: "dish", ingredient: "dill" }],
};
const health = (patch: Partial<Health>) => ({ allergies: [], diets: [], ...patch });
const nameOf = (idea: { id: string }) => cs.samples.products[idea.id as keyof typeof cs.samples.products].name;
const run = (h: ReturnType<typeof health> | null, craving: Parameters<typeof recommend>[4] = null, p = profile) =>
  recommend(foodIdeas, nameOf, p, h, craving);

describe("filtr alergenů a diet", () => {
  it("produkt s alergenem z profilu nikdy nepustí", () => {
    for (const craving of [null, "sweet", "salty", "spicy", "light", "drink"] as const) {
      for (const { idea } of run(health({ allergies: ["nuts", "milk"] }), craving).items) {
        expect(idea.allergens ?? []).not.toContain("nuts");
        expect(idea.allergens ?? []).not.toContain("milk");
      }
    }
    expect(run(health({ allergies: ["nuts"] }), "sweet").hidden).toMatchObject([{ idea: { id: "pralines" }, allergens: ["nuts"] }]);
  });
  it("oblíbená surovina alergii nepřebije", () => {
    const likesNuts = { ...profile, likes: [{ label: "x", kind: "ingredient" as const, ingredient: "hazelnut" }] };
    expect(run(health({ allergies: ["nuts"] }), null, likesNuts).items.some((r) => r.idea.id === "pralines")).toBe(false);
  });
  it("nevhodné pro dietu skryje", () => {
    const { items, hidden } = run(health({ diets: ["vegan"] }));
    expect(hidden.map((h) => h.idea.id)).toContain("kimchi");
    expect(items.every((r) => r.dietUnknown || r.idea.suitableFor?.includes("vegan"))).toBe(true);
  });
  it("neznámé složení označí, nevydává ho za bezpečné", () => {
    const olives = run(health({ diets: ["vegan"] })).items.find((r) => r.idea.id === "olives");
    expect(olives).toMatchObject({ allergensUnknown: true, dietUnknown: true });
  });
  it("hlavní surovina nechtěného jídla posune produkt na konec", () => {
    const last = run(null).items.at(-1);
    expect(last?.disliked).toEqual(["dill"]);
    expect(run(null).items.slice(-2).map((r) => r.idea.id).sort()).toEqual(["dillSpread", "pickles"]);
  });
  it("důvody bere jen z profilu", () => {
    expect(run(null).items.find((r) => r.idea.id === "chickpeas")).toMatchObject({ liked: ["chickpea"], tastes: ["salty", "spicy"] });
    for (const r of run(null, null, emptyProfile).items) expect([r.liked, r.tastes, r.disliked]).toEqual([[], [], []]);
  });
  it("sleva rozhodne jen mezi stejně vhodnými tipy", () => {
    const order = (p: Profile) => recommend(foodIdeas, (i) => i.id, p, null, null, ["drinks"]).items;
    expect(order(emptyProfile)[0]!.idea.category).toBe("drinks");
    const loves = order({ ...emptyProfile, likes: [{ label: "kimchi", kind: "other", ingredient: null, love: true }] });
    expect(loves[0]!.idea.id).toBe("kimchi");
  });
  it("„Miluju to“ přidá víc než „mám rád“, alergii ale nepřebije", () => {
    const name = "Kimchi ze zelí";
    const score = (likes: Profile["likes"]) => recommend(foodIdeas, (i) => (i.id === "kimchi" ? name : i.id), { ...emptyProfile, likes }, null, null).items.find((r) => r.idea.id === "kimchi")!.score;
    const entry = { label: name, kind: "other" as const, ingredient: null };
    expect(score([entry])).toBeGreaterThan(score([]));
    expect(score([{ ...entry, love: true }])).toBeGreaterThan(score([entry]));
    const allergic = foodIdeas.find((i) => i.allergens?.length)!;
    const result = recommend(foodIdeas, () => name, { ...emptyProfile, likes: [{ ...entry, love: true }] }, { allergies: allergic.allergens!, diets: [] }, null);
    expect(result.items.some((r) => r.idea.id === allergic.id)).toBe(false);
  });
  it("Už nikdy tip skryje, Nelíbí ho jen posune na konec", () => {
    const rated = (never?: true) => ({ ...profile, dislikes: [{ label: "Kimchi ze zelí", kind: "other" as const, ingredient: null, never }] });
    expect(run(null, null, rated(true)).items.some((r) => r.idea.id === "kimchi")).toBe(false);
    expect(run(null, null, rated()).items.at(-1)?.idea.id).toBe("kimchi");
  });
  it("hledá bez diakritiky", () => {
    expect(normalizeText(" Zázvorová ")).toBe("zazvorova");
  });
});

describe("alergeny v textu", () => {
  it.each([
    ["Smetanový jogurt", "milk"], ["hladká mouka", "gluten"], ["Těstoviny penne", "gluten"], ["sójová omáčka", "soy"], ["sójová omáčka", "gluten"],
    ["Kešu natural", "nuts"], ["arašídové máslo", "peanuts"], ["vaječné nudle", "eggs"], ["Lososový filet", "fish"], ["hummus", "sesame"],
    ["Whole milk", "milk"], ["kari pasta", "crustaceans"], ["zeleninový bujón", "celery"], ["eidam 30%", "milk"],
  ] as const)("%s obsahuje %s", (text, allergen) => expect(allergensInText(text)).toContain(allergen));
  it.each([
    ["kokosové mléko", "milk"], ["arašídové máslo", "milk"], ["kakaové máslo", "milk"], ["muškátový ořech", "nuts"], ["rýžová mouka", "gluten"],
    ["mrkev", "milk"], ["kari pasta", "gluten"], ["brambory", "gluten"],
  ] as const)("%s neobsahuje %s", (text, allergen) => expect(allergensInText(text)).not.toContain(allergen));
  it("katalog surovin nemá nikdy méně alergenů, než pozná text", () => {
    for (const id of ingredientIds) expect(ingredientInfo(id).allergens, id).toEqual(expect.arrayContaining(allergensInText(ingredients[id][0])));
  });
  it("pozná rozpor s dietou", () => {
    expect(dietConflicts("hovězí maso", [])).toEqual(["vegetarian", "vegan"]);
    expect(dietConflicts("máslo", ["milk"])).toEqual(["vegan", "lactoseFree"]);
    expect(dietConflicts("mrkev", [])).toEqual([]);
  });
});

describe("nákup podle jídla", () => {
  it("rozezná jídlo a počet lidí", () => {
    expect(parseDish("svíčková pro 4")).toEqual({ dish: "svíčková", persons: 4 });
    expect(parseDish("guláš pro 6 lidí")).toEqual({ dish: "guláš", persons: 6 });
    expect(parseDish("omáčka pro děti")).toEqual({ dish: "omáčka pro děti", persons: null });
    expect(parseDish("rizoto pro 0")).toEqual({ dish: "rizoto pro 0", persons: null });
  });
  it("najde recept i bez diakritiky a podle názvu v obou jazycích", () => {
    expect(findRecipe("SVICKOVA")).toBe("svickova");
    expect(findRecipe("rampouch")).toBeNull();
    for (const id of recipeIds) expect(findRecipe(cs.dishes[id])).toBe(id);
  });
  it("přepočítá množství a zaokrouhlí nahoru", () => {
    expect(shoppingAmount(0.25 * 2, "pcs")).toBe(1);
    expect(shoppingAmount(720, "g")).toBe(750);
    expect(shoppingAmount(61, "g")).toBe(65);
    const beef = buildShopping(recipeLines("svickova"), 4, emptyProfile, null)[0];
    expect(beef).toMatchObject({ ingredient: "beef", amount: 750, unit: "g" });
  });
  it("zakáže alergen i dietu a jen upozorní na nechtěnou surovinu", () => {
    const lines = buildShopping(recipeLines("dillSauce"), 2, profile, { allergies: ["milk"], diets: ["glutenFree"] });
    const by = (id: string) => lines.find((l) => l.ingredient === id);
    expect(by("milk")?.allergens).toEqual(["milk"]);
    expect(by("butter")?.allergens).toEqual(["milk"]);
    expect(by("flour")?.diets).toEqual(["glutenFree"]);
    expect(by("dill")).toMatchObject({ disliked: true, allergens: [], diets: [] });
    expect(by("potato")).toMatchObject({ disliked: false, allergens: [], diets: [] });
  });
  it("stroužky česneku přepočítá na gramy", () => {
    expect(clovesToGrams({ name: "Česnek", perPerson: 1, unit: "pcs" })).toEqual({ name: "Česnek", perPerson: 5, unit: "g" });
    expect(clovesToGrams({ name: "Cibule", perPerson: 1, unit: "pcs" })).toEqual({ name: "Cibule", perPerson: 1, unit: "pcs" });
  });
  it("alergen pozná i tam, kde ho AI zapomněla", () => {
    const [line] = buildShopping([{ ingredient: null, name: "Zakysaná smetana", perPerson: 50, unit: "g", category: "dairy", allergens: [] }], 1, emptyProfile, { allergies: ["milk"], diets: [] });
    expect(line?.allergens).toEqual(["milk"]);
  });
});

describe("slovník surovin", () => {
  it("odvodí hlavní surovinu jídla", () => {
    expect(matchFood("Koprovka")).toEqual({ type: "dish", id: "dill" });
    expect(matchFood("  cesnecka ")).toEqual({ type: "dish", id: "garlic" });
  });
  it("u papriky se zeptá, přesný název pozná", () => {
    expect(matchFood("paprika")).toEqual({ type: "ambiguous", options: ["bellPepper", "paprikaSpice"] });
    expect(matchFood("mletá paprika")).toEqual({ type: "ingredient", id: "paprikaSpice" });
    expect(matchFood("plněná paprika")).toEqual({ type: "dish", id: "bellPepper" });
  });
  it("neznámé nehádá", () => {
    expect(matchFood("babiččina bašta")).toEqual({ type: "unknown" });
    expect(matchFood("constructor")).toEqual({ type: "unknown" });
  });
});

describe("profil", () => {
  it("odmítne hodnoty mimo rozsah", () => {
    expect(profileSchema.safeParse({ ...emptyProfile, tastes: { sweet: 6 } }).success).toBe(false);
    expect(profileSchema.safeParse({ ...emptyProfile, householdSize: 0 }).success).toBe(false);
    expect(profileSchema.safeParse(emptyProfile).success).toBe(true);
  });
  it("pozná, jestli má host co převádět", () => {
    expect(hasUserData(emptyUserData)).toBe(false);
    expect(hasUserData({ ...emptyUserData, profile })).toBe(true);
  });
  it("přesměruje jen na povolené adresy", () => {
    expect(safePath("/pruvodce")).toBe("/pruvodce");
    for (const evil of ["//evil.example", "https://evil.example", "/\\evil", "/profil@evil", null]) expect(safePath(evil)).toBe("/");
  });
});

const product = (id: string, patch: Partial<ComparedProduct>): ComparedProduct => ({
  id, price: null, amount: null, quality: null, composition: null, durability: null, warranty: null, ...patch,
});

describe("skóre", () => {
  const a = product("a", { price: 100, quality: 50 });
  const b = product("b", { price: 200, quality: 90 });
  const c = product("c", { price: 150, quality: 80, warranty: 24 });

  it("vybere vítěze podle priorit", () => {
    expect(compare([a, b], ["price"]).winners).toEqual(["a"]);
    expect(compare([a, b], ["quality"]).winners).toEqual(["b"]);
    expect(compare([a, b, c], ["price", "quality"]).winners).toEqual(["c"]);
  });
  it("přizná remízu", () => {
    expect(compare([a, b], ["price", "quality"]).winners).toEqual(["a", "b"]);
  });
  it("prioritu s chybějícím údajem vynechá a nahlásí", () => {
    const result = compare([a, c], ["price", "warranty"]);
    expect(result.counted).toEqual(["price"]);
    expect(result.skipped).toEqual(["warranty"]);
  });
  it("bez dat nebo se samotným produktem vítěze neurčí", () => {
    expect(compare([a, b], ["warranty"]).winners).toEqual([]);
    expect(compare([a], ["price"]).winners).toEqual([]);
    expect(compare([a, b], []).winners).toEqual([]);
  });
  it("u různě velkých balení rozhoduje cena za jednotku", () => {
    const small = product("small", { price: 30, amount: { value: 500, unit: "ml" } });
    const large = product("large", { price: 40, amount: { value: 1000, unit: "ml" } });
    expect(compare([small, large], ["price"]).winners).toEqual(["large"]);
    expect(prosAndCons([small, large], "small", ["price"])).toEqual({ pros: [], cons: ["price"] });
  });
  it("najde levnější, lepší a nejvýhodnější alternativu", () => {
    const found = findAlternatives([a, b, c], "c");
    expect(found).toEqual({ cheaper: "a", better: "b", value: null, by: "quality" });
    expect(findAlternatives([product("x", {}), a], "x")).toEqual({ cheaper: null, better: null, value: null, by: null });
  });
  it("bez ceny najde aspoň lepší složení a dražší větší balení pozná jako levnější", () => {
    const foods = [product("d", { composition: 25 }), product("a", { composition: 100 }), product("n", {})];
    expect(findAlternatives(foods, "d")).toEqual({ cheaper: null, better: "a", value: null, by: "composition" });
    const small = product("small", { price: 30, amount: { value: 100, unit: "g" }, quality: 80 });
    const large = product("large", { price: 60, amount: { value: 400, unit: "g" }, quality: 78 });
    expect(findAlternatives([small, large], "small")).toMatchObject({ cheaper: "large", better: null, value: "large" });
  });
  it("ukázkové sady jdou porovnat", () => {
    for (const set of sampleComparisons) expect(compare(set.products, ["price", "quality"]).winners.length).toBeGreaterThan(0);
  });
});

describe("slevy", () => {
  const today = "2026-12-30";
  const status = (validUntil: string | null, used = false) => couponStatus({ validUntil, used }, today);
  it("určí stav včetně hraničních dnů a přelomu roku", () => {
    expect(status("2026-12-30")).toBe("expiring");
    expect(status("2027-01-02")).toBe("expiring");
    expect(status("2027-01-03")).toBe("active");
    expect(status("2026-12-29")).toBe("expired");
    expect(status(null)).toBe("active");
    expect(status("2026-12-29", true)).toBe("used");
  });
  it("řadí podle hlasů, ne podle provize", () => {
    const c = (id: string, worked: number, failed: number, affiliate: boolean) => ({ id, worked, failed, affiliate }) as PublicCoupon;
    const sorted = sortByReliability([c("one", 1, 0, true), c("none", 0, 0, true), c("many", 90, 5, false)]);
    expect(sorted.map((x) => x.id)).toEqual(["many", "one", "none"]);
  });
});

describe("datum", () => {
  it("řídí se českým časem", () => {
    expect(todayInPrague(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(todayInPrague(new Date("2026-07-01T22:30:00Z"))).toBe("2026-07-02");
  });
  it("počítá dny přes změnu času", () => {
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
  });
});

describe("vysvětlení od AI", () => {
  it("odhalí číslo, které v podkladech není", () => {
    const facts = { price: 39.9, score: 78, name: "Skyr 140 g" };
    expect(unsupportedNumbers("Skyr stojí 39,90 Kč a má 78 bodů.", facts)).toEqual([]);
    expect(unsupportedNumbers("Stojí 1 290 Kč.", { price: 1290 })).toEqual([]);
    expect(unsupportedNumbers("Teď je o 20 % levnější.", facts)).toEqual([20]);
  });
  it("čte čísla česky i anglicky", () => expect(numbersInText("1 290,50 a 3.5 a 1,290")).toEqual([1290.5, 3.5, 1290]));
});
