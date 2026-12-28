import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { parseHits } = await import("@/lib/open-food-facts");

describe("Open Food Facts", () => {
  it("převede skutečný tvar odpovědi", () => {
    expect(parseHits({ hits: [{
      code: "20005832", product_name: "Dark chocolate 50% Cocoa", product_name_cs: "Hořká čokoláda", brands: ["xx:fin-carre"], quantity: "100g",
      allergens: ["en:soybeans"], traces: ["en:milk", "en:nuts"], ingredients_text_cs: "Cukr, kakaová hmota",
      nutriscore_grade: "e", compared_to_category: "en:dark-chocolates",
      image_front_small_url: "https://images.openfoodfacts.org/images/products/20005832/front_en.253.200.jpg",
    }] })).toEqual([{
      code: "20005832", name: "Hořká čokoláda", brand: "fin-carre", quantity: "100g", allergens: ["soy"], traces: ["milk", "nuts"],
      ingredients: "Cukr, kakaová hmota", image: "https://images.openfoodfacts.org/images/products/20005832/front_en.253.200.jpg", nutriscore: "e", category: "en:dark-chocolates",
    }]);
  });
  it("chybějící alergeny jsou neznámé, ne žádné", () => {
    const [p] = parseHits({ hits: [{ code: "8594001240005", product_name: "Skyr", nutriscore_grade: "unknown", compared_to_category: 'x" OR "' }] });
    expect(p).toMatchObject({ allergens: null, brand: null, quantity: null, image: null, nutriscore: null, category: null });
  });
  it("zahodí záznamy bez názvu, duplicity a cizí adresy obrázků", () => {
    const hits = [{ code: "11111111" }, { code: "22222222", product_name: "A", image_front_small_url: "https://evil.example/x.jpg" }, { code: "22222222", product_name: "B" }, { code: "../x", product_name: "C" }, null];
    expect(parseHits({ hits })).toMatchObject([{ name: "A", image: null }]);
  });
});
