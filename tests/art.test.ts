import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { artFor, categoryFor, dishArt, recipeArt } from "@/lib/art";
import { artNames } from "@/lib/art-names";
import { recipeIds } from "@/lib/recipes";

describe("obrázky", () => {
  it.each([
    ["Mrkev", "mrkev", "produce"], ["Jogurt borůvkový", "jogurt", "dairy"], ["Prací gel", "praci", "household"],
    ["Sprchový gel", "sampon", "household"], ["Zubní pasta", "zuby", "household"], ["Toaletní papír", "papir", "household"],
    ["Ovesný nápoj", "oves", "drinks"], ["Mletá paprika", "koreni", "pantry"], ["Paprikový lusk", "paprika", "produce"],
    ["Hovězí maso", "hovezi", "dairy"], ["Máslové sušenky", "susenky", "snacks"], ["Baterie AA", "baterie", "household"],
  ])("%s", (name, art, category) => {
    expect(artFor(name)).toBe(art);
    expect(categoryFor(name)).toBe(category);
  });
  it("co nezná, nehádá", () => {
    expect(artFor("Dárek pro babičku")).toBeNull();
    expect(categoryFor("Dárek pro babičku")).toBeNull();
    expect(artFor("Pečicí papír")).toBeNull();
    expect(dishArt("sekaná")).toBeNull();
  });
  it("každý recept má obrázek a sprite je aktuální", () => {
    const sprite = readFileSync("public/art.svg", "utf8");
    for (const name of [...artNames, ...recipeIds.map(recipeArt)]) expect(sprite).toContain(`id="${name}"`);
  });
});
