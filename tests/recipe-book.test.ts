import { describe, expect, it } from "vitest";
import { plateArt } from "@/lib/art";
import { recipeToRaw } from "@/lib/ingredient-lines";
import { rescale, savedRecipeSchema } from "@/lib/recipe-book";
import { recipeFromText } from "@/lib/recipe-text";
import { recipeLines } from "@/lib/recipes";

describe("recept z textu", () => {
  it("přečte název, porce, suroviny i postup podle nadpisů", () => {
    expect(recipeFromText("Babiččina bábovka\nPro 4 osoby\n\nSuroviny:\n- 250 g polohrubé mouky\n• 3 vejce\nNa polevu:\n100 g čokolády\nšpetka soli\n\nPostup\n1. Smíchej.\n2. Peč 40 minut.")).toEqual({
      name: "Babiččina bábovka", servings: 4, lines: ["250 g polohrubé mouky", "3 vejce", "100 g čokolády", "špetka soli"], note: "Postup\n1. Smíchej.\n2. Peč 40 minut.",
    });
  });
  it("zvládne suroviny na jednom řádku i anglický recept", () => {
    expect(recipeFromText("Lívance\nIngredience: 2 vejce, 200 g mouky, 300 ml mléka")!.lines).toEqual(["2 vejce", "200 g mouky", "300 ml mléka"]);
    expect(recipeFromText("Pancakes\nServes 2\nIngredients\n1 cup flour\n2 eggs\nMethod\nMix.")).toMatchObject({ servings: 2, lines: ["1 cup flour", "2 eggs"], note: "Method\nMix." });
  });
  it("bez nadpisu bere jen řádky s množstvím a kroky postupu nechá být", () => {
    expect(recipeFromText("Guláš\n500 g hovězího\n2 cibule\nCibuli osmahni a přidej maso.\nDus 2 hodiny.")).toMatchObject({ name: "Guláš", lines: ["500 g hovězího", "2 cibule"] });
    expect(recipeFromText("Postup\n1. Rozehřej pánev\n2. Přidej máslo")).toBeNull();
    expect(recipeFromText("Smíchej mouku s vejcem a mlékem a usmaž palačinky.")).toBeNull();
  });
  it("nevymyslí počet porcí", () => {
    expect(recipeFromText("Suroviny\n2 vejce\n100 g másla")!.servings).toBeNull();
  });
});

describe("uložený recept", () => {
  const recipe = (raw: unknown, over = {}) => ({ id: "11111111-1111-4111-8111-111111111111", name: "Bábovka", raw, scale: "persons", servings: 4, url: null, note: null, ai: null, foreign: false, savedAt: "2026-12-29T10:00:00.000Z", ...over });
  it("uloží suroviny z textu i z nabídky a zpátky je přečte stejně, i s alergeny", () => {
    for (const raw of [recipeToRaw(["250 g mouky", "3 vejce", "sůl"], 4), recipeLines("svickova")]) {
      const saved = savedRecipeSchema.parse(JSON.parse(JSON.stringify(recipe(raw))));
      expect(saved.raw).toEqual(JSON.parse(JSON.stringify(raw)));
      expect(saved.raw.some((l) => l.allergens.includes("gluten"))).toBe(true);
    }
  });
  it("neznámou surovinu nechá jako název a nebezpečný odkaz odmítne", () => {
    const [line] = recipeToRaw(["250 g mouky"], 1);
    expect(savedRecipeSchema.parse(recipe([{ ...line, ingredient: "zrusena" }])).raw[0]!.ingredient).toBeNull();
    expect(savedRecipeSchema.safeParse(recipe([line], { url: "javascript:alert(1)" })).success).toBe(false);
    expect(savedRecipeSchema.safeParse(recipe([])).success).toBe(false);
  });
  it("změna porcí nechá celkové množství stejné", () => {
    const raw = recipeToRaw(["200 g mouky", "sůl"], null);
    expect(rescale(raw, null, 4).map((l) => l.perPerson)).toEqual([50, null]);
    expect(rescale(rescale(raw, null, 4), 4, null)).toEqual(raw);
  });
});

it("jídlo bez vlastního obrázku zastoupí hlavní surovina", () => {
  expect(plateArt("Babiččina bábovka", recipeToRaw(["50 ml mléka", "250 g mouky", "3 vejce"], 1))).toBe("mouka");
  expect(plateArt("Něco", [])).toBeNull();
});
