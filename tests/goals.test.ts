import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { catalog } from "@/lib/catalog";
import { emptyItem, toCompared } from "@/lib/compare-item";
import { readFacts, unpackFacts, type Facts } from "@/lib/facts";
import { brandFor, foodFit, goalFit, goalReasons, isChosenBrand } from "@/lib/goals";
import { adviceFor, materialFit, materialsIn } from "@/lib/materials";
import { parseProductPage } from "@/lib/product-page";

const facts = (f: Partial<Facts>): Facts => ({ kcal: null, protein: null, carbs: null, sugars: null, fat: null, saturated: null, fiber: null, salt: null, nova: null, additives: null, codes: [], organic: false, packaging: [], ...f });
const food = (f: Partial<Facts>, nutriscore: "a" | "e" | null = null) => ({ facts: facts(f), nutriscore });

describe("cíle u potravin", () => {
  it("bez údaje neřekne nic, nikdy ho nehádá", () => {
    for (const g of ["nontoxic", "lose", "gain", "recomp", "protein", "healthy"] as const) expect(foodFit(food({}), [g]), g).toBeNull();
    expect(foodFit(food({ kcal: 100 }), ["save", "quick"])).toBeNull();
  });
  it("každý cíl dá přednost tomu správnému", () => {
    const skyr = food({ kcal: 63, protein: 11, fat: 0.2, additives: 0, nova: 1 }, "a");
    const chips = food({ kcal: 540, protein: 6, fat: 34, additives: 6, nova: 4 }, "e");
    for (const g of ["nontoxic", "lose", "gain", "recomp", "protein", "healthy"] as const) expect(foodFit(skyr, [g])!, g).toBeGreaterThan(foodFit(chips, [g])!);
    expect(goalReasons(skyr, ["nontoxic"])).toEqual([{ key: "noAdditives", value: 0 }]);
    expect(goalReasons(chips, ["lose"])[0]).toEqual({ key: "kcal", value: 540 });
  });
  it("hodnoty, které si odporují, zahodí", () => {
    expect(unpackFacts([250, 77, 45, 3, 2, 0, 5, 1, 3, 2, 0, 1])).toMatchObject({ kcal: null, protein: null, nova: 3, additives: 2, packaging: ["plastic"] });
    expect(unpackFacts([250, 9, 45, 3, 2, 0, 5, 1, null, null, 1, 6])).toMatchObject({ kcal: 250, protein: 9, additives: null, organic: true, packaging: ["glass", "paper"] });
  });
  it("detail bez složení netvrdí, že je bez přídatných látek", () => {
    expect(readFacts({ additives_tags: [], nutriments: { proteins_100g: 5 } })).toMatchObject({ additives: null, protein: 5 });
    expect(readFacts({ additives_tags: ["en:e322", "en:e322i", "en:e471"], ingredients_n: 4 })).toMatchObject({ additives: 3, codes: ["E322", "E322I", "E471"].map((c) => expect.stringMatching(new RegExp(c, "i"))) });
    expect(readFacts({ product_name: "x" })).toBeNull();
  });
  it("katalog řadí podle cíle a bez něj podle oblíbenosti", () => {
    const c = catalog()!;
    const bread = c.kinds().find((k) => k.name === "chléb/pečivo")!.id;
    const average = (goals: Parameters<typeof c.browse>[4], of: (f: Facts) => number | null) => {
      const known = c.browse("bakery", bread, 12, 0, goals).flatMap((p) => (p.facts ? (of(p.facts) ?? []) : []));
      return known.reduce((a, b) => a + b, 0) / known.length;
    };
    expect(average(["gain"], (f) => f.protein)).toBeGreaterThan(average([], (f) => f.protein) * 1.5);
    expect(average(["nontoxic"], (f) => f.additives)).toBeLessThan(average([], (f) => f.additives));
    expect(c.similar("0000000000000", 5)).toBeNull();
  });
});

describe("materiály", () => {
  it.each([
    ["Vařečka z bukového dřeva", ["wood"], []], ["Kávovar celonerezový, nádržka plastová", ["steel", "plastic"], []], ["Pánev s teflonovým povrchem", ["nonstick"], []],
    ["Lahev bez BPA, materiál Tritan", ["plastic"], ["bpaFree"]], ["Pánev nerez, bez PFAS", ["steel"], ["pfasFree"]], ["Nerezová dóza bez plastu", ["steel"], ["plasticFree"]],
    ["Nepřilnavá pánev bez PFOA", ["nonstick"], []], ["Nepřilnavá pánev, PTFE-free", ["nonstick"], []], ["Hrníček modrý", [], []], ["Medový chléb", [], []],
  ])("%s", (text, has, claims) => expect(materialsIn(text)).toEqual({ has, claims }));
  it("rozhoduje nejhorší uvedený materiál a neuvedený není dobrý ani špatný", () => {
    const fit = (text: string) => materialFit(materialsIn(text));
    expect(fit("nerez")).toBe(100);
    expect(fit("nerez, plast")!).toBeLessThan(60);
    expect(fit("teflon")).toBe(0);
    expect(fit("Kávovar DeLonghi")).toBeNull();
  });
  it("v porovnání vyhraje nerez nad plastem, jen když o to člověk stojí", () => {
    const item = (name: string, value: string) => ({ ...emptyItem(name, name, "2026-12-30T00:00:00.000Z"), extra: [{ name: "Materiál", value }] });
    expect(toCompared(item("A", "nerez"), ["nontoxic"]).composition).toBeGreaterThan(toCompared(item("B", "plast"), ["nontoxic"]).composition!);
    expect(goalFit(item("A", "nerez"), ["lose"])).toBeNull();
    expect(goalFit(item("A nerez", "").extra.length ? { ...item("Konvice", "Nerez"), extra: [{ name: "Balení", value: "plast" }] } : item("x", ""), ["nontoxic"])).toBeNull();
  });
  it("materiál přečte z popisu na stránce obchodu", () => {
    const page = (extra: object) => parseProductPage(`<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Kávovar X", offers: { price: 1, priceCurrency: "CZK" }, ...extra })}</script>`)!;
    expect(page({ material: "Nerez" }).extra[0]).toEqual({ name: "Materiál", value: "Nerez" });
    expect(page({ description: "Skvělá káva. Tělo je z nerezové oceli. Rychlý ohřev." }).extra[0]).toEqual({ name: "Materiál podle popisu", value: "Tělo je z nerezové oceli." });
    expect(page({ description: "Skvělá káva." }).extra).toEqual([]);
  });
  it("radí u věcí do kuchyně", () => expect(["pákový kávovar", "vařečka", "pánev 28 cm", "jogurt", "panenka"].map(adviceFor)).toEqual(["coffee", "spoon", "pan", null, null]));
});

describe("oblíbené značky", () => {
  const brands = [{ item: "hrášek", brand: "Bonduelle" }, { item: "kávovar", brand: "La Marzocco" }];
  it("najde značku k věci", () => {
    expect(brandFor("Hrášek", brands)).toBe("Bonduelle");
    expect(brandFor("mléko", brands)).toBeNull();
    expect(isChosenBrand({ name: "Hrášek 425 ml", brand: "Bonduelle" }, brands)).toBe(true);
    expect(isChosenBrand({ name: "Zlatá kukuřice", brand: "Bonduelle" }, brands)).toBe(false);
    expect(isChosenBrand({ name: "Hrášek", brand: "Giana" }, brands)).toBe(false);
  });
});
