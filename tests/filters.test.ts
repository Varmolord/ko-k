import { describe, expect, it } from "vitest";
import { allergensInText, dietConflicts } from "@/lib/allergens";
import { couponStatus } from "@/lib/coupons";
import { bestDeal, couponFits, dealsByStore, dealsForItems, discounted, sameStore, type WalletCoupon } from "@/lib/deals";
import { checkProduct, type Checkable } from "@/lib/product-check";
import { emptyProfile, type Allergen, type ComparedProduct, type Diet } from "@/lib/schemas";
import { compare, findAlternatives } from "@/lib/scoring";

describe("filtr alergií", () => {
  it.each([
    ["kaseinát sodný", "milk"], ["sýrová omáčka", "milk"], ["Vanilková zmrzlina", "milk"], ["pesto", "milk"], ["pomazánkové máslo", "milk"], ["caffè latte", "milk"], ["tiramisu", "eggs"],
    ["žito", "gluten"], ["ječný slad", "gluten"], ["sladový výtažek", "gluten"], ["vánočka", "gluten"], ["kobliha", "gluten"], ["oplatky", "gluten"], ["müsli", "gluten"], ["perník", "gluten"], ["palačinky", "eggs"],
    ["matjesy", "fish"], ["krabí tyčinky", "fish"], ["pangasius", "fish"], ["štika", "fish"], ["herring", "fish"], ["mořský vlk", "fish"],
    ["raci", "crustaceans"], ["mušle", "molluscs"], ["podzemnice olejná", "peanuts"], ["nattó", "soy"], ["burčák", "sulphites"],
    ["VEJCE", "eggs"], ["Ml\u00e9ko", "milk"], ["Mle\u0301ko", "milk"], ["Su\u0301r, sy\u0301r", "milk"], ["kokosové mléko, sušené mléko", "milk"], ["rýžová mouka, pšeničná mouka", "gluten"],
  ] as const)("%s obsahuje %s", (text, allergen) => expect(allergensInText(text)).toContain(allergen));
  it.each([
    ["syrová zelenina", "milk"], ["sladká paprika", "gluten"], ["sladidlo", "gluten"], ["vánoční čaj", "gluten"], ["bezlepkové müsli", "gluten"], ["rakytník", "crustaceans"],
    ["müsli", "molluscs"], ["brambory", "milk"], ["okurky", "fish"],
  ] as const)("%s neobsahuje %s", (text, allergen) => expect(allergensInText(text)).not.toContain(allergen));

  const user = (allergies: Allergen[], diets: Diet[] = []) => ({ health: { allergies, diets, consentVersion: "1", consentedAt: "2026-01-01T00:00:00Z" }, profile: emptyProfile });
  const product = (over: Partial<Checkable>): Checkable => ({ name: "Výrobek", ingredients: null, allergens: null, traces: [], ...over });
  it("stačí jediný zdroj: údaj databáze, stopy, složení nebo název", () => {
    for (const p of [{ allergens: ["milk"] }, { traces: ["milk"] }, { ingredients: "cukr, syrovátka" }, { name: "Jogurt" }] as Partial<Checkable>[]) {
      expect(checkProduct(product(p), user(["milk"])).allergens, JSON.stringify(p)).toEqual(["milk"]);
    }
  });
  it("prázdný seznam alergenů v databázi nepřebije složení", () => {
    expect(checkProduct(product({ allergens: [], ingredients: "pšeničná mouka, vejce" }), user(["eggs", "gluten"])).allergens.sort()).toEqual(["eggs", "gluten"]);
  });
  it("hlásí jen to, co má uživatel v profilu, bez souhlasu nic", () => {
    expect(checkProduct(product({ allergens: ["nuts", "milk"] }), user(["nuts"])).allergens).toEqual(["nuts"]);
    expect(checkProduct(product({ allergens: ["nuts"] }), { health: null, profile: emptyProfile })).toMatchObject({ allergens: [], diets: [] });
  });
  it("dieta pozná maso, med i alergen", () => {
    expect(dietConflicts("želatina", [])).toEqual(["vegetarian", "vegan"]);
    expect(dietConflicts("med", [])).toEqual(["vegan"]);
    expect(checkProduct(product({ ingredients: "ančovičky" }), user([], ["vegetarian"])).diets).toEqual(["vegetarian"]);
  });
});

const today = "2026-12-29";
const coupon = (over: Partial<WalletCoupon> = {}): WalletCoupon => ({
  kind: "coupon", id: "11111111-1111-4111-8111-111111111111", store: "Albert", discount: { type: "percent", value: 10 }, code: "A", codeType: null,
  validUntil: null, minPurchase: null, conditions: null, category: null, url: null, used: false, ...over,
});
const amount = (value: number): WalletCoupon["discount"] => ({ type: "amount", value });

describe("platnost slev", () => {
  it.each([["2026-12-28", "expired"], ["2026-12-29", "expiring"], ["2027-01-01", "expiring"], ["2027-01-02", "active"], [null, "active"]] as const)("do %s je %s", (validUntil, status) => {
    expect(couponStatus({ used: false, validUntil }, today)).toBe(status);
    expect(couponStatus({ used: true, validUntil }, today)).toBe("used");
  });
  it("přestupný den a přelom roku počítá správně", () => {
    expect(couponStatus({ used: false, validUntil: "2028-02-29" }, "2028-02-28")).toBe("expiring");
    expect(couponStatus({ used: false, validUntil: "2027-12-31" }, "2028-01-01")).toBe("expired");
  });
});

describe("kombinování slev a minimální nákup", () => {
  const product = { price: 500, store: "albert" };
  it("nikdy nesečte dvě slevy, ani když platí obě", () => {
    expect(bestDeal(product, [coupon(), coupon({ discount: amount(60) })], today)).toMatchObject({ price: 440, state: "applied" });
  });
  it("ověřená sleva má přednost před vyšší, kterou ověřit nejde", () => {
    const big = { discount: { type: "percent", value: 80 } } as const;
    expect(bestDeal(product, [coupon({ ...big, conditions: "s aplikací" }), coupon()], today)).toMatchObject({ price: 450, state: "applied" });
    expect(bestDeal(product, [coupon({ ...big, minPurchase: 501 }), coupon()], today)).toMatchObject({ price: 450, state: "applied" });
  });
  it("minimální nákup se měří cenou před slevou, na hranici platí", () => {
    expect(bestDeal(product, [coupon({ minPurchase: 500 })], today)).toMatchObject({ price: 450, state: "applied" });
    expect(bestDeal(product, [coupon({ minPurchase: 500.01 })], today)?.state).toBe("min");
    expect(bestDeal(product, [coupon({ minPurchase: 0 })], today)?.state).toBe("applied");
  });
  it("nesplněné minimum převáží nad podmínkou, aby se cena nezapočítala", () => {
    expect(bestDeal(product, [coupon({ minPurchase: 900, conditions: "x" })], today)?.state).toBe("min");
  });
  it("textová sleva ani sleva jinde cenu nezmění", () => {
    expect(bestDeal(product, [coupon({ discount: { type: "other", text: "1+1" } }), coupon({ store: "Lidl" })], today)).toBeNull();
  });
  it("cenu zaokrouhlí na haléře a nepustí pod nulu", () => {
    expect([discounted(0.1 + 0.2, { type: "percent", value: 0.01 }), discounted(33.33, { type: "percent", value: 33 }), discounted(5, amount(5)), discounted(5, amount(6))]).toEqual([0.3, 22.33, 0, 0]);
  });
  it("podobný název obchodu nestačí, doména druhého řádu ano", () => {
    for (const [a, b] of [["Albert", "Alberto"], ["Albert", "albert.evil.example"], ["", "Albert"]] as const) expect(sameStore(a, b), `${a} ${b}`).toBe(false);
    expect(sameStore("https://www.albert.cz/akce", "ALBERT")).toBe(true);
  });
  it("prošlá ani použitá sleva se neukáže u pokladny ani u seznamu", () => {
    const wallet = [coupon({ validUntil: "2026-12-28" }), coupon({ used: true })];
    expect(dealsByStore(wallet, ["Albert"], today)).toEqual([]);
    expect(dealsForItems([{ store: "Albert", category: "dairy", done: false }], wallet, today)).toEqual([]);
    expect(dealsForItems([{ store: "Albert", category: "dairy", done: true }], [coupon()], today)).toEqual([]);
  });
  it("sleva na oddělení sedí jen na něj a jen v tom obchodě", () => {
    const dairy = coupon({ category: "dairy" });
    expect([couponFits(dairy, { store: null, category: "dairy" }), couponFits(dairy, { store: "Lidl", category: "dairy" }), couponFits(dairy, { store: "Albert", category: "drinks" }), couponFits(coupon(), { store: null, category: "dairy" })]).toEqual([true, false, false, false]);
  });
});

describe("skóre v krajních případech", () => {
  const item = (id: string, over: Partial<ComparedProduct> = {}): ComparedProduct => ({ id, price: null, amount: null, quality: null, composition: null, durability: null, warranty: null, ...over });
  it("chybějící údaj nikoho nezvýhodní ani neposune do vítězů", () => {
    const result = compare([item("a", { price: 10, quality: 90 }), item("b", { price: 20 })], ["price", "quality"]);
    expect(result).toEqual({ scores: [100, 0], winners: ["a"], counted: ["price"], skipped: ["quality"] });
  });
  it("bez společného údaje, s jedním produktem nebo bez priorit nikdo nevyhrává", () => {
    expect(compare([item("a", { price: 1 }), item("b")], ["price"]).winners).toEqual([]);
    expect(compare([item("a", { price: 1 })], ["price"])).toMatchObject({ scores: [null], winners: [] });
    expect(compare([item("a", { price: 1 }), item("b", { price: 2 })], [])).toMatchObject({ scores: [null, null], winners: [] });
    expect(compare([], ["price"])).toMatchObject({ scores: [], winners: [] });
  });
  it("cena se srovnává za jednotku, jen když ji mají všichni ve stejné", () => {
    const small = item("small", { price: 20, amount: { value: 100, unit: "g" } });
    const large = item("large", { price: 50, amount: { value: 1000, unit: "g" } });
    expect(compare([small, large], ["price"]).winners).toEqual(["large"]);
    expect(compare([small, { ...large, amount: { value: 1000, unit: "ml" } }], ["price"]).winners).toEqual(["small"]);
    expect(compare([small, { ...large, amount: null }], ["price"]).winners).toEqual(["small"]);
  });
  it("skóre je vždy 0 až 100 a na pořadí produktů nezáleží", () => {
    const all = [item("a", { price: 9, quality: 0 }), item("b", { price: 10_000_000, quality: 100 }), item("c", { price: 500, quality: 55 })];
    const forward = compare(all, ["price", "quality"]);
    const back = compare([...all].reverse(), ["price", "quality"]);
    for (const score of forward.scores) expect(score).toBeGreaterThanOrEqual(0);
    for (const score of forward.scores) expect(score).toBeLessThanOrEqual(100);
    expect(back.scores).toEqual([...forward.scores].reverse());
  });
  it("alternativa bez ceny nebo hodnocení se nevydává za lepší", () => {
    expect(findAlternatives([item("a", { price: 10, quality: 50 }), item("b")], "a")).toMatchObject({ cheaper: null, better: null, value: null });
    expect(findAlternatives([item("a")], "neznamy")).toMatchObject({ cheaper: null, by: null });
  });
});
