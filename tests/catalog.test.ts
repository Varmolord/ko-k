import { describe, expect, it, vi } from "vitest";
import { goods } from "@/data/goods";
import { allergensInText } from "@/lib/allergens";
import { suggestGoods } from "@/lib/suggest";

vi.mock("server-only", () => ({}));
const { createCatalog, catalog } = await import("@/lib/catalog");

const small = createCatalog({
  date: "2026-12-29", allergens: ["gluten", "milk"], kinds: [["dairy", "máslo"], ["snacks", "sušenky"], ["dairy", "jogurt"]],
  prices: { "8590000000017": [19.9, "2026-12-20", "Lidl", false, true], "8590000000024": [50, "2020-01-01", "Albert", false, false] },
  products: [
    ["8590000000017", "Máslové sušenky", "Opavia", "100 g", "cs.12", 1, [0, 1], [], "e"],
    ["8590000000024", "Jihočeské", "Madeta", "250 g", null, 0, [1], [], null],
    ["8590000000031", "Čerstvé máslo", "Olma", "250 g", "cs.3", 0, null, [0], null],
    ["20724696", "Jogurt bílý", "Pilos", "150 g", "cs.27", 2, [1], [], "a"],
  ],
});
const names = (q: string) => small.search(q, 10).map((p) => p.name);

describe("katalog výrobků", () => {
  it("najde výrobek podle názvu, značky i druhu, bez háčků a v jiném tvaru", () => {
    expect(names("maslo")).toEqual(["Čerstvé máslo", "Jihočeské", "Máslové sušenky"]);
    expect(names("madeta")).toEqual(["Jihočeské"]);
    expect(names("madeta máslo")).toEqual(["Jihočeské"]);
    expect(names("jogurty")).toEqual(["Jogurt bílý"]);
    expect(names("rum")).toEqual([]);
  });
  it("chybějící alergeny nevydává za výrobek bez alergenů", () => {
    expect(small.search("čerstvé", 1)[0]).toMatchObject({ allergens: null, traces: ["gluten"] });
    expect(small.search("sušenky", 1)[0]).toMatchObject({ allergens: ["gluten", "milk"], department: "snacks" });
  });
  it("cenu ukáže s obchodem a datem, starou vynechá", () => {
    vi.useFakeTimers({ now: new Date("2026-12-29T12:00:00Z") });
    expect(small.byCode("8590000000017")?.price).toEqual({ price: 19.9, date: "2026-12-20", store: "Lidl", perKg: false, discounted: true });
    expect(small.byCode("8590000000024")?.price).toBeNull();
    expect(small.byCode("20724696")?.price).toBeNull();
    vi.useRealTimers();
  });
  it("skládá adresu fotky i pro krátký kód", () => {
    expect(small.byCode("20724696")?.image).toBe("https://images.openfoodfacts.org/images/products/000/002/072/4696/front_cs.27.200.jpg");
    expect(small.byCode("0000020724696")?.name).toBe("Jogurt bílý");
    expect(small.byCode("1")).toBeNull();
  });
  it("listuje podle oddělení a druhu", () => {
    expect(small.browse("dairy", null, 10)).toHaveLength(3);
    expect(small.browse("dairy", 2, 10).map((p) => p.name)).toEqual(["Jogurt bílý"]);
    expect(small.browse("dairy", null, 1, 1)[0]?.name).toBe("Čerstvé máslo");
  });
  it("přiložený soubor má správný tvar a běžné věci v něm jsou", () => {
    const full = catalog()!;
    expect(full.size).toBeGreaterThan(3000);
    for (const q of ["máslo", "mléko", "jogurt", "čokoláda", "madeta", "kofola", "těstoviny", "káva"]) expect(full.search(q, 5).length, q).toBe(5);
  });
});

describe("našeptávání surovin", () => {
  const first = (q: string) => suggestGoods(q, "cs").map((s) => s.name);
  it("začne od slova, které člověk píše", () => {
    expect(first("xyz")).toEqual([]);
    expect(first("mou")[0]).toBe("Mouka hladká");
    expect(first("jablko")[0]).toBe("Jablka");
    expect(first("rohlík")[0]).toBe("Rohlíky");
    expect(first("hladka mouka")[0]).toBe("Mouka hladká");
    expect(suggestGoods("butter", "en")[0]?.name).toBe("Butter");
  });
  it("vlastní zvyk má přednost", () => {
    expect(suggestGoods("mléko", "cs", [{ name: "Mléko Tatra", category: "dairy", days: 4, last: "2026-12-20" }])[0]?.name).toBe("Mléko Tatra");
  });
  it("slovník nemá dvojí ani prázdné názvy", () => {
    expect(new Set(goods.map((g) => g.cs)).size).toBe(goods.length);
    expect(goods.every((g) => g.cs && g.en)).toBe(true);
    expect(goods.length).toBeGreaterThan(300);
    expect(allergensInText("Mléko polotučné")).toContain("milk");
  });
});
