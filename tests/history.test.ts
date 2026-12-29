import { describe, expect, it } from "vitest";
import { basketTotal, lastPrices, linePrice, monthSpending, parsePrice, purchasedItems } from "@/lib/basket";
import { addDays } from "@/lib/dates";
import { remember, runningOut, type HistoryEntry } from "@/lib/frequent";
import { itemActions } from "@/lib/item-actions";
import { emptyOutbox, overlay } from "@/lib/list-sync";
import { purchaseSchema, readItems, type ListItem, type Purchase, type PurchasedItem } from "@/lib/schemas";

const CHATA = "11111111-1111-4111-8111-111111111111";
let n = 0;
const item = (name: string, over: Partial<ListItem> = {}): ListItem => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, name, category: "other", quantity: 1, store: null, done: false, uses: [], listId: null, price: null, ...over,
});
const bought = (name: string, over: Partial<PurchasedItem> = {}): PurchasedItem => ({ name, category: "other", quantity: 1, uses: [], price: null, bought: true, ...over });
const purchase = (date: string, items: PurchasedItem[], over: Partial<Purchase> = {}): Purchase => ({ id: crypto.randomUUID(), date, list: null, store: null, total: null, items, ...over });
const use = (dish: string, amount: number) => ({ dish, amount, unit: "g" as const });
const lists = (items: ListItem[], listId: string | null = null) => {
  let all = items;
  return { ...itemActions(() => all, (c) => (all = overlay(all, { ...emptyOutbox, ...c })), listId), all: () => all };
};

describe("na kolik nákup vyjde", () => {
  const known = lastPrices([
    purchase("2026-12-01", [bought("Mléko", { price: 20 })]),
    purchase("2026-12-20", [bought("mléko", { price: 24.9 }), bought("Mouka", { price: 50, uses: [use("Bábovka", 500)] })]),
  ]);
  it("bere poslední známou cenu, ale ne cenu surovin k jídlu", () => {
    expect([...known]).toEqual([["mleko", 24.9]]);
    expect(linePrice(item("Mléko", { quantity: 2 }), known)).toEqual({ value: 49.8, remembered: true });
    expect(linePrice(item("Mléko", { price: 0, quantity: 2 }), known)).toEqual({ value: 0, remembered: false });
    expect(linePrice(item("Mléko", { uses: [use("Kaše", 200)] }), known)).toBeNull();
  });
  it("sečte jen známé ceny a řekne, u kolika věcí chybí", () => {
    expect(basketTotal([item("Mléko"), item("Sůl", { price: 9.9, quantity: 3 }), item("Kmín"), item("Pepř")], known)).toEqual({ sum: 54.6, missing: 2, remembered: true });
    expect(basketTotal([item("a", { price: 0.1 }), item("b", { price: 0.2 })], new Map())).toEqual({ sum: 0.3, missing: 0, remembered: false });
    expect(basketTotal([], known)).toEqual({ sum: 0, missing: 0, remembered: false });
  });
  it("do historie zapíše cenu známou při nákupu", () => {
    expect(purchasedItems([item("Mléko", { done: true, store: "Lidl" })], known)).toEqual([bought("Mléko", { price: 24.9 })]);
  });
  it("útrata za měsíc počítá jen vyplněné částky", () => {
    const all = [purchase("2026-12-01", [], { total: 100.1 }), purchase("2026-12-31", [], { total: 200.2 }), purchase("2026-12-05", []), purchase("2026-11-30", [], { total: 999 })];
    expect(monthSpending(all, "2026-12")).toEqual({ paid: 300.3, count: 3, missing: 1 });
  });
  it("přečte české i anglické zápisy částky a nesmysl odmítne", () => {
    expect(["34,90", "1 234,5 Kč", "12.5", "20,-", "0", ""].map((x) => parsePrice(x))).toEqual([34.9, 1234.5, 12.5, 20, 0, null]);
    expect(["abc", "-5", "1,234", "1e5", "100001", "1.2.3"].map((x) => parsePrice(x))).toEqual(Array(6).fill(undefined));
  });
});

describe("zapomenuté odškrtnutí", () => {
  it("neodškrtnutá věc je v historii zvlášť a ceny neovlivní", () => {
    const open = item("Eidam", { price: 60 });
    const [left] = purchasedItems([open], new Map(), false);
    expect(left).toEqual(bought("Eidam", { price: 60, bought: false, id: open.id }));
    expect(lastPrices([purchase("2026-12-29", [left!])]).size).toBe(0);
    expect(lastPrices([purchase("2026-12-29", [{ ...left!, bought: true }])]).get("eidam")).toBe(60);
  });
  it("starší nákupy bez příznaku jsou celé koupené", () => {
    const { bought: _, ...old } = bought("Mléko");
    expect(_).toBe(true);
    expect(purchaseSchema.parse({ ...purchase("2026-12-01", []), items: [old] }).items[0]!.bought).toBe(true);
  });
  it("zaškrtnout všechno jde vrátit a co už bylo v košíku, tam zůstane", () => {
    const [a, b] = [item("a", { done: true }), item("b")];
    const list = lists([a, b]);
    const undo = list.setDone([a.id, b.id], true);
    expect(list.all().every((i) => i.done)).toBe(true);
    undo();
    expect(list.all()).toEqual([a, b]);
  });
});

describe("víc seznamů", () => {
  it("přidává, slučuje i bere zpátky jen na otevřeném seznamu", () => {
    const list = lists([item("Mléko"), item("Sůl", { listId: CHATA })], CHATA);
    const { results, undo } = list.addItems([{ name: "Mléko", category: "dairy", quantity: 1, store: null }]);
    expect(results[0]!.kind).toBe("new");
    expect(list.all().map((i) => [i.name, i.listId])).toEqual([["Mléko", null], ["Sůl", CHATA], ["Mléko", CHATA]]);
    undo();
    expect(list.all()).toHaveLength(2);
    list.addDish("Polévka", [{ name: "Mléko", category: "dairy", amount: 200, unit: "ml" }]);
    expect(list.all().map((i) => [i.name, i.listId, i.uses.length])).toEqual([["Mléko", null, 0], ["Sůl", CHATA, 0], ["Mléko", CHATA, 1]]);
  });
  it("věc z jiného seznamu nejde odebrat omylem", () => {
    const milk = item("Mléko");
    const list = lists([milk], CHATA);
    list.removeItems([milk.id]);
    expect(list.all()).toEqual([milk]);
  });
  it("přesun na jiný seznam jde vrátit", () => {
    const list = lists([item("Sůl", { listId: CHATA })], CHATA);
    const id = list.all()[0]!.id;
    list.updateItem(id, { listId: null });
    expect(list.all()).toMatchObject([{ id, listId: null }]);
    list.updateItem(id, { listId: CHATA });
    expect(list.all()).toMatchObject([{ id, listId: CHATA }]);
  });
  it("řádky z databáze přečte se seznamem i cenou, vadnou cenu zahodí a starší databázi zvládne", () => {
    const { listId: _l, price: _p, ...row } = item("Sůl");
    expect([_l, _p]).toEqual([null, null]);
    expect(readItems([{ ...row, list_id: CHATA, price: 12.5 }, { ...row, price: -1 }, row, null, 5]).map((i) => [i.listId, i.price])).toEqual([[CHATA, 12.5], [null, null], [null, null]]);
  });
});

describe("nákup z historie znovu", () => {
  it("vrátí věci i množství podle jídel a jde to celé vzít zpátky", () => {
    const start = [item("Mléko"), item("Mouka", { uses: [use("Lívance", 100)] })];
    const list = lists(start);
    const undo = list.addAgain([bought("mléko", { quantity: 2 }), bought("Mouka", { uses: [use("Bábovka", 500), use("Koláč", 200)] }), bought("Vejce", { uses: [use("Bábovka", 4)] }), bought("Káva")]);
    expect(list.all().map((i) => [i.name, i.quantity, i.uses.map((u) => u.dish)])).toEqual([
      ["Mléko", 3, []], ["Mouka", 1, ["Lívance", "Bábovka", "Koláč"]], ["Káva", 1, []], ["Vejce", 1, ["Bábovka"]],
    ]);
    undo();
    expect(list.all()).toEqual(start);
  });
});

describe("co nejspíš dochází", () => {
  const today = "2026-12-29";
  const entry = (over: Partial<HistoryEntry> = {}): HistoryEntry => ({ name: "Mléko", category: "dairy", days: 4, last: addDays(today, -7), gap: 7, ...over });
  const due = (over: Partial<HistoryEntry> = {}, onLists: { name: string }[] = []) => runningOut([entry(over)], onLists, today).length === 1;
  it("spočítá obvyklou dobu mezi nákupy", () => {
    const all = ["2026-12-01", "2026-12-01", "2026-12-08", "2026-12-15", "2026-12-25"].reduce<HistoryEntry[]>((e, day) => remember(e, [{ name: "Mléko", category: "dairy" }], day), []);
    expect(all).toEqual([{ name: "Mléko", category: "dairy", days: 4, last: "2026-12-25", gap: 8 }]);
  });
  it("zeptá se, až uplyne obvyklá doba", () => {
    expect(due()).toBe(true);
    expect(due({ last: addDays(today, -6) })).toBe(false);
  });
  it("neptá se na věc z kteréhokoli seznamu, málo kupovanou ani dávno opuštěnou", () => {
    expect(due({}, [{ name: "mleko" }])).toBe(false);
    expect(due({ days: 2 })).toBe(false);
    expect(due({ gap: undefined })).toBe(false);
    expect(due({ last: addDays(today, -60) })).toBe(false);
  });
  it("po Teď ne dá pokoj na další obvyklou dobu a nové přidání odklad zruší", () => {
    expect(due({ last: addDays(today, -10), asked: addDays(today, -3) })).toBe(false);
    expect(due({ last: addDays(today, -14), asked: addDays(today, -7) })).toBe(true);
    expect(remember([entry({ asked: today })], [{ name: "Mléko", category: "dairy" }], today)[0]).not.toHaveProperty("asked");
  });
});
