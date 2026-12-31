import { describe, expect, it } from "vitest";
import { atHome, cleanPantry, cookable, freshness, packSize, pantryItemSchema, parseExpiry, readAmount, stockFor, takeFrom, usable, type PantryItem } from "@/lib/pantry";
import { recipeLines } from "@/lib/recipes";

const today = "2026-12-31";
let n = 0;
const item = (name: string, over: Partial<PantryItem> = {}): PantryItem => pantryItemSchema.parse({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, name, category: "other", amount: 500, unit: "g", expires: null, dateKind: null, place: "pantry", image: null, addedAt: "2026-12-31T10:00:00.000Z", ...over,
});

describe("datum z obalu", () => {
  it.each([
    ["31.12.26", "2026-12-31"], ["Spotřebujte do: 05. 01. 2027", "2027-01-05"], ["15 03 27 L4512 14:30", "2027-03-15"], ["15/03/2027", "2027-03-15"], ["2027-02-28", "2027-02-28"],
    ["12/2027", "2027-12-31"], ["02.2028", "2028-02-29"], ["06/27", "2027-06-30"], ["3.1.", "2027-01-03"], ["28.12.", "2026-12-28"],
    ["31.02.27", null], ["45.13.27", null], ["L45121430", null], ["", null], ["01.01.1999", null], ["12.12.2099", null],
  ])("%s → %s", (text, iso) => expect(parseExpiry(text, today)).toBe(iso));
});

describe("čerstvost", () => {
  it("datum spotřeby hlídá přísněji než trvanlivost", () => {
    const at = (expires: string | null, dateKind: PantryItem["dateKind"]) => ({ expires, dateKind });
    expect(freshness(at("2026-12-31", "use"), today)).toBe("soon");
    expect(freshness(at("2026-12-30", "use"), today)).toBe("past");
    expect(freshness(at("2027-01-06", "use"), today)).toBe("ok");
    expect(freshness(at("2027-01-06", "best"), today)).toBe("soon");
    expect(freshness(at(null, null), today)).toBe("unknown");
    expect([usable(at("2026-12-30", "use"), today), usable(at("2026-12-30", null), today), usable(at("2026-12-30", "best"), today)]).toEqual([false, false, true]);
  });
});

describe("fotka zásob", () => {
  const seen = { name: "mouka", brand: null, count: 1, packageAmount: null, unit: null, dateText: null, dateKind: null, place: "pantry" as const, category: "pantry" as const };
  it("sečte balení, datum přepočítá a co neví, si nevymyslí", () => {
    const found = cleanPantry({ items: [{ ...seen, name: "polohrubá mouka", brand: "Babiččina volba", count: 2, packageAmount: 1000, unit: "g", dateText: "06/2027", dateKind: "best" }, { ...seen, name: "jablko", count: 4 }, { ...seen, name: "jogurt", dateText: "nečitelné", dateKind: "use" }, { ...seen, name: " " }, { ...seen, count: -3, packageAmount: 1e9, unit: "g" }] }, today);
    expect(found).toHaveLength(4);
    expect(found[0]).toMatchObject({ name: "Polohrubá mouka, Babiččina volba", amount: 2000, unit: "g", expires: "2027-06-30", dateKind: "best" });
    expect(found[1]).toMatchObject({ amount: 4, unit: "pcs", expires: null });
    expect(found[2]).toMatchObject({ expires: null, dateKind: null });
    expect(found[3]).toMatchObject({ amount: 1, unit: "pcs" });
  });
  it("přečte velikost balení i zapsané množství", () => {
    expect(["4 x 125 g", "0,5 l", "1 kg", "33 cl", "10 ks", "velké", null].map(packSize)).toEqual([{ amount: 500, unit: "g" }, { amount: 500, unit: "ml" }, { amount: 1000, unit: "g" }, { amount: 330, unit: "ml" }, { amount: 10, unit: "pcs" }, null, null]);
    expect(readAmount("1,5", "kg")).toEqual({ amount: 1500, unit: "g" });
    expect(readAmount("", "l")).toEqual({ amount: null, unit: "ml" });
    for (const bad of ["0", "-1", "moc", "1e5", "9999999"]) expect(readAmount(bad, "g")).toBeUndefined();
  });
});

describe("co je doma", () => {
  const milk = { ingredient: "milk" as const, name: "mléko", need: 400, unit: "ml" as const };
  it("polotučné mléko je mléko, kokosové ne", () => {
    const sure = (name: string) => atHome(milk, [item(name)], today).map((f) => f.sure);
    expect(sure("Polotučné mléko, Madeta")).toEqual([true]);
    expect(sure("Trvanlivé mléko 1,5 %")).toEqual([true]);
    expect(sure("Kokosové mléko")).not.toContain(true);
    expect(sure("Mléčná čokoláda")).not.toContain(true);
    expect(sure("Rýže")).toEqual([]);
  });
  it("věc po datu spotřeby nenabídne", () => {
    expect(atHome(milk, [item("Mléko", { expires: "2026-12-30", dateKind: "use" })], today)).toEqual([]);
  });
  it("spočítá, kolik dokoupit, a různé jednotky nesčítá", () => {
    expect(stockFor(milk, [item("Mléko", { amount: 300, unit: "ml" })], today)).toMatchObject({ have: 300, missing: 100 });
    expect(stockFor(milk, [item("Mléko", { amount: 1000, unit: "ml" })], today)).toMatchObject({ missing: 0 });
    expect(stockFor(milk, [item("Mléko", { amount: 2, unit: "pcs" })], today)).toMatchObject({ have: null, missing: null });
    expect(stockFor(milk, [item("Mléko", { amount: null, unit: "ml" })], today)).toMatchObject({ missing: null });
    expect(stockFor(milk, [], today)).toBeNull();
  });
  it("odečítá od toho, co projde nejdřív", () => {
    const old = item("Mléko", { amount: 300, unit: "ml", expires: "2027-01-02" });
    const fresh = item("Mléko", { amount: 1000, unit: "ml", expires: "2027-02-02" });
    const taken = takeFrom([milk], [fresh, old], today);
    expect(taken.remove.map((i) => i.id)).toEqual([old.id]);
    expect(taken.save).toEqual([{ ...fresh, amount: 900 }]);
    expect(takeFrom([milk], [item("Kokosové mléko", { unit: "ml" })], today)).toEqual({ save: [], remove: [] });
  });
  const dishes = (["risotto", "bolognese", "pancakes", "lentils"] as const).map((name) => ({ name, raw: recipeLines(name) }));
  const order = (stock: PantryItem[]) => cookable(dishes, stock, today).map((c) => c.dish.name);
  it("pořadí jídel určuje datum, ne počet surovin", () => {
    const home = [item("Rýže"), item("Cibule"), item("Máslo"), item("Těstoviny"), item("Mrkev"), item("Mleté maso", { expires: "2027-01-05" })];
    expect(order([...home, item("Žampiony", { expires: "2027-01-01" })])[0]).toBe("risotto");
    expect(order([...home, item("Žampiony", { expires: "2027-01-09" })])[0]).toBe("bolognese");
  });
  it("další jídlo řeší to, na co první nestačí", () => {
    const stock = [item("Žampiony", { expires: "2027-01-01" }), item("Rýže"), item("Cibule"), item("Máslo", { expires: "2027-01-02" }), item("Mléko", { unit: "ml", expires: "2027-01-03" }), item("Mouka"), item("Těstoviny"), item("Mleté maso")];
    expect(order(stock).slice(0, 2)).toEqual(["risotto", "pancakes"]);
  });
  it("na zachránění stačí třetina surovin, jinak polovina, a prošlé maso do jídla nedá", () => {
    const need = [item("Mleté maso", { expires: "2027-01-01" }), item("Cibule"), item("Mrkev")];
    expect(order(need)).toEqual(["bolognese"]);
    expect(order([item("Mleté maso"), item("Cibule"), item("Mrkev")])).toEqual([]);
    expect(order([item("Mleté maso", { expires: "2026-12-30", dateKind: "use" }), item("Cibule"), item("Mrkev")])).toEqual([]);
  });
});
