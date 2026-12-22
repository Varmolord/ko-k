import { describe, expect, it } from "vitest";
import { sampleComparisons, sampleProducts, sampleProfile } from "@/data/samples";
import { couponStatus, sortByReliability } from "@/lib/coupons";
import { addDays, daysBetween, todayInPrague } from "@/lib/dates";
import { normalizeText, recommend } from "@/lib/matching";
import { discountPercent, unitPrice } from "@/lib/pricing";
import type { ComparedProduct, PublicCoupon } from "@/lib/schemas";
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

describe("filtr alergenů", () => {
  it("produkt s alergenem z profilu nikdy nepustí", () => {
    for (const craving of [null, "sweet", "salty", "spicy", "light", "drink"] as const) {
      const ids = recommend(sampleProducts, sampleProfile, craving).items.map((r) => r.product.id);
      expect(ids).not.toContain("pralines");
    }
    expect(recommend(sampleProducts, sampleProfile, "sweet").hidden.map((p) => p.id)).toEqual(["pralines"]);
  });
  it("neznámé složení označí, nevydává ho za bezpečné", () => {
    const olives = recommend(sampleProducts, sampleProfile, null).items.find((r) => r.product.id === "olives");
    expect(olives?.allergensUnknown).toBe(true);
  });
  it("nemám rád posune produkt na konec", () => {
    const last = recommend(sampleProducts, sampleProfile, null).items.at(-1);
    expect(last?.product.id).toBe("dillSpread");
    expect(last?.disliked).toEqual(["dill"]);
  });
  it("hledá bez diakritiky", () => {
    expect(normalizeText(" Zázvorová ")).toBe("zazvorova");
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
    expect(found.cheaper?.id).toBe("a");
    expect(found.better?.id).toBe("b");
    expect(found.value).toBeNull();
    expect(findAlternatives([product("x", {}), a], "x")).toEqual({ cheaper: null, better: null, value: null });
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
