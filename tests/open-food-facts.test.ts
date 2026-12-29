import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (run: unknown) => run }));
vi.mock("@/lib/rate-limit", () => ({ serverSlot: () => true }));
const { parseDetail, parseHits, parsePhotos, productByCode } = await import("@/lib/open-food-facts");

describe("Open Food Facts", () => {
  it("převede skutečný tvar odpovědi", () => {
    expect(parseHits({ hits: [{
      code: "20005832", product_name: "Dark chocolate 50% Cocoa", product_name_cs: "Hořká čokoláda", brands: ["xx:fin-carre"], quantity: "100g",
      allergens: ["en:soybeans"], traces: ["en:milk", "en:nuts"], ingredients_text_cs: "Cukr, kakaová hmota",
      nutriscore_grade: "e", compared_to_category: "en:dark-chocolates",
      image_front_small_url: "https://images.openfoodfacts.org/images/products/20005832/front_en.253.200.jpg",
    }] })).toEqual([{
      db: "food", photos: [{ kind: "front", small: "https://images.openfoodfacts.org/images/products/20005832/front_en.253.200.jpg", large: "https://images.openfoodfacts.org/images/products/20005832/front_en.253.200.jpg" }],
      code: "20005832", name: "Hořká čokoláda", brand: "fin-carre", quantity: "100g", allergens: ["soy"], traces: ["milk", "nuts"],
      ingredients: "Cukr, kakaová hmota", image: "https://images.openfoodfacts.org/images/products/20005832/front_en.253.200.jpg", nutriscore: "e", category: "en:dark-chocolates", facts: null,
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

const img = (file: string, site = "openfoodfacts") => `https://images.${site}.org/images/products/859/400/${file}.jpg`;

describe("fotky výrobku", () => {
  it("vybere od každého pohledu jednu, nejraději českou, ve správném pořadí", () => {
    expect(parsePhotos({
      nutrition: { display: { fr: img("n.400") } },
      front: { display: { en: img("en.400"), cs: img("cs.400") }, small: { cs: img("cs.200") } },
      packaging: { small: { en: img("p.200", "openbeautyfacts") } },
      jine: { display: { cs: img("x") } },
    })).toEqual([
      { kind: "front", large: img("cs.400"), small: img("cs.200") },
      { kind: "nutrition", large: img("n.400"), small: img("n.400") },
      { kind: "packaging", large: img("p.200", "openbeautyfacts"), small: img("p.200", "openbeautyfacts") },
    ]);
  });
  it.each([
    "http://images.openfoodfacts.org/a.jpg", "https://images.openfoodfacts.org.evil.example/a.jpg", "https://evil.example/images.openfoodfacts.org/a.jpg",
    "https://images.openfoodfacts.org@evil.example/a.jpg", "https://images.openfoodfacts.org:8443/a.jpg", "javascript:alert(1)", "data:image/svg+xml,x", "", 5,
  ])("nepustí %s", (url) => expect(parsePhotos({ front: { display: { cs: url } } })).toEqual([]));
  it("cizí českou fotku nahradí povolenou v jiném jazyce", () => {
    expect(parsePhotos({ front: { display: { cs: "https://evil.example/a.jpg", de: img("de") } } })).toMatchObject([{ large: img("de") }]);
  });
  it.each([null, "x", [], { front: null }, { front: { display: [1] } }])("nesmyslný tvar je bez fotek", (v) => expect(parsePhotos(v)).toEqual([]));
  it("detail doplní databázi, fotky i malý obrázek", () => {
    expect(parseDetail({ product: { product_name: "Šampon", selected_images: { front: { display: { en: img("f", "openbeautyfacts") } } } } }, "8594000000001", "beauty"))
      .toMatchObject({ db: "beauty", name: "Šampon", allergens: null, image: img("f", "openbeautyfacts"), photos: [{ kind: "front" }] });
    expect(parseDetail({ status: 0 }, "8594000000001")).toBeUndefined();
  });
});

describe("hledání podle kódu", () => {
  afterEach(() => vi.unstubAllGlobals());
  const serve = (...answers: (() => Response)[]) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(new URL(url).hostname);
      return answers[asked.length - 1]!();
    });
    return asked;
  };
  const found = () => Response.json({ product: { product_name: "Mýdlo", image_nutrition_url: img("n.400"), image_packaging_url: "https://evil.example/p.jpg" } });
  const to = (location: string) => () => new Response(null, { status: 302, headers: { location } });

  it("přesměrování do sesterské databáze složí samo", async () => {
    const asked = serve(to("https://world.openbeautyfacts.org/api/v3/product/1"), found);
    expect(await productByCode("8594000000001")).toMatchObject({ db: "beauty", name: "Mýdlo", photos: [{ kind: "nutrition", large: img("n.400") }] });
    expect(asked).toEqual(["world.openfoodfacts.org", "world.openbeautyfacts.org"]);
  });
  it.each(["https://evil.example/", "https://openbeautyfacts.org.evil.example/", "https://evilopenbeautyfacts.org/", "http://world.openbeautyfacts.org/", "https://a@world.openbeautyfacts.org/", "/jinam"])(
    "přesměrování na %s nenásleduje", async (location) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const asked = serve(to(location));
      expect(await productByCode("8594000000001")).toBeNull();
      expect(asked).toHaveLength(1);
    });
  it("přesměrování dokola ukončí", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const asked = serve(to("https://world.openbeautyfacts.org/"), to("https://world.openfoodfacts.org/"));
    expect(await productByCode("8594000000001")).toBeNull();
    expect(asked).toHaveLength(2);
  });
  it("začne databází, ve které výrobek už známe, a řídí se typem z odpovědi", async () => {
    const asked = serve(() => Response.json({ product: { product_name: "Granule", product_type: "petfood" } }));
    expect(await productByCode("8594000000001", "product")).toMatchObject({ db: "petfood" });
    expect(asked).toEqual(["world.openproductsfacts.org"]);
  });
  it("odliší neznámý kód od výpadku", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    serve(() => new Response("{}", { status: 404 }));
    expect(await productByCode("8594000000001")).toBeUndefined();
    serve(() => new Response("", { status: 503 }));
    expect(await productByCode("8594000000001")).toBeNull();
  });
});
