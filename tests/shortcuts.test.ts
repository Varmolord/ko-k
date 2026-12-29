import { vi } from "vitest";
vi.mock("server-only", () => ({}));
import { describe, expect, it } from "vitest";
import { dealsForItems, couponFits } from "@/lib/deals";
import { parseDetail } from "@/lib/open-food-facts";
import { defaultShortcuts, parseShortcuts } from "@/lib/shortcuts";

describe("rychlá tlačítka", () => {
  it("drží pořadí, zahodí duplicity a poškozený zápis nahradí výchozím", () => {
    expect(parseShortcuts('["scan","cards","scan"]')).toEqual(["scan", "cards"]);
    expect(parseShortcuts("[]")).toEqual([]);
    for (const bad of [null, "{", '["evil"]', "5"]) expect(parseShortcuts(bad)).toEqual(defaultShortcuts);
  });
});

describe("slevy na věci ze seznamu", () => {
  const coupon = (over: object) => ({ kind: "coupon" as const, id: "a", store: "Albert", discount: { type: "percent" as const, value: 20 }, code: null, codeType: null, validUntil: null, minPurchase: null, conditions: null, category: null, url: null, used: false, ...over });
  const item = (over: object = {}) => ({ name: "Jogurt", store: null as string | null, category: "dairy", done: false, ...over });
  it("sleva na oddělení sedí na oddělení, cizí obchod nikdy", () => {
    expect(couponFits(coupon({ category: "dairy" }) as never, item())).toBe(true);
    expect(couponFits(coupon({ category: "bakery" }) as never, item())).toBe(false);
    expect(couponFits(coupon({ category: "dairy" }) as never, item({ store: "Billa" }))).toBe(false);
    expect(couponFits(coupon({}) as never, item({ store: "albert" }))).toBe(true);
    expect(couponFits(coupon({}) as never, item())).toBe(false);
  });
  it("koupené věci a prošlé slevy vynechá", () => {
    const today = "2026-12-29";
    expect(dealsForItems([item()], [coupon({ category: "dairy" })] as never, today)).toHaveLength(1);
    expect(dealsForItems([item({ done: true })], [coupon({ category: "dairy" })] as never, today)).toHaveLength(0);
    expect(dealsForItems([item()], [coupon({ category: "dairy", validUntil: "2026-12-28" })] as never, today)).toHaveLength(0);
  });
});

describe("detail podle čárového kódu", () => {
  it("převede pole a neuvedené alergeny nevydává za žádné", () => {
    const json = { product: { product_name_cs: "Mléko", brands: "Tatra, X", quantity: "1 l", allergens_tags: ["en:milk"], traces_tags: [], image_front_small_url: "https://evil.example/x.jpg" } };
    expect(parseDetail(json, "8593807234287")).toMatchObject({ code: "8593807234287", name: "Mléko", brand: "Tatra, X", allergens: ["milk"], image: null });
    expect(parseDetail({ product: { product_name: "X", allergens_tags: [] } }, "12345678")?.allergens).toBeNull();
    expect(parseDetail({ status: 0 }, "12345678")).toBeUndefined();
  });
});
