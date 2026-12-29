import { describe, expect, it, vi } from "vitest";
import { frequent, healthConflicts, isDisliked, remember, type HistoryEntry } from "@/lib/frequent";
import { itemActions, storeActions } from "@/lib/item-actions";
import { createListStore, emptyOutbox, isEmpty, overlay, type Outbox, type SyncReply } from "@/lib/list-sync";
import { guessCategory, parseItems } from "@/lib/parse-items";
import type { ListItem } from "@/lib/schemas";

const item = (n: number, over: Partial<ListItem> = {}): ListItem => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, name: `v${n}`, category: "other", quantity: 1, store: null, done: false, uses: [], listId: null, price: null, ...over,
});
const add = (name: string, over = {}) => ({ name, category: "other" as const, quantity: 1, store: null, ...over });
const parsed = (text: string) => parseItems(text).map((i) => (i.quantity === 1 ? i.name : `${i.quantity}× ${i.name}`));

describe("vložený text", () => {
  it("rozdělí věci a pozná počty i množství", () => {
    expect(parsed("mléko, 2x chleba, 500 g mouky")).toEqual(["mléko", "2× chleba", "mouka 500 g"]);
    expect(parsed("rohlíky 10 ks\nvejce (2x)\n3 × jogurt bílý;máslo x2")).toEqual(["10× rohlíky", "2× vejce", "3× jogurt bílý", "2× máslo"]);
    expect(parsed("10 rohlíků, 2 mléka,3 piva")).toEqual(["10× rohlíky", "2× mléko", "3× pivo"]);
  });
  it("desetinnou čárku nebere jako oddělovač", () => {
    expect(parsed("1,5 l mléka, 2,5 kg brambor,mléko 1,5 %")).toEqual(["mléko 1,5 l", "brambory 2,5 kg", "mléko 1,5 %"]);
    expect(parsed("mléko 1, 5 rohlíků")).toEqual(["mléko 1", "5× rohlíky"]);
    expect(parsed("2x 0,5 l smetany")).toEqual(["2× smetana 0,5 l"]);
    expect(parsed("půl kila másla, 20 deka šunky, 1.5 l vody")).toEqual(["máslo 0,5 kg", "šunka 20 dkg", "voda 1.5 l"]);
  });
  it("neznámý tvar nechá, jak ho člověk napsal", () => {
    expect(parsed("500 g hladké mouky")).toEqual(["500 g hladké mouky"]);
    expect(guessCategory("500 g hladké mouky")).toBe("pantry");
    expect(parsed("chleba (kmínový, krájený)")).toEqual(["chleba (kmínový, krájený)"]);
  });
  it("názvy s číslem nejsou počty", () => {
    for (const name of ["7 Days", "3 v 1 káva", "2XL tričko", "baterie AA 4", "100% džus", "Coca-Cola 0,5 l", "7UP", "500 rohlíků", "0 x mléko"]) expect(parsed(name)).toEqual([name]);
  });
  it("odrážky, čtverečky, číslování a nadpisy ze zpráv zahodí", () => {
    expect(parsed("Nákup:\r\n- mléko\r\n• 2x chleba\r\n[ ] sůl\r\n1. pepř\r\n2) cukr\r\n\r\n - [x] rýže.")).toEqual(["mléko", "2× chleba", "sůl", "pepř", "cukr", "rýže"]);
    expect(parsed(" , ;\n - ")).toEqual([]);
    expect(parsed("https://obchod.cz/a,b;c")).toEqual(["https://obchod.cz/a,b;c"]);
  });
  it("dlouhý text zkrátí na meze seznamu", () => {
    expect(parseItems("x".repeat(200))[0]!.name).toHaveLength(80);
    expect(parseItems(Array.from({ length: 300 }, (_, i) => `věc${i}`).join("\n"))).toHaveLength(100);
  });
});

/** Seznam hosta v paměti. */
function guest(start: ListItem[]) {
  let items = start;
  return { ...itemActions(() => items, (c) => (items = overlay(items, { ...emptyOutbox, ...c }))), get: () => items };
}

describe("stejná věc podruhé", () => {
  it("zvýší počet, ať je napsaná jakkoli, a jde vzít zpátky", () => {
    const list = guest([item(1, { name: "Mléko", quantity: 2 }), item(2, { name: "Chléb" })]);
    const { results, undo } = list.addItems([add("mleko "), add("chleba", { quantity: 3 }), add("Sůl")]);
    expect(results.map((r) => r.kind)).toEqual(["more", "more", "new"]);
    expect(list.get().map((i) => [i.name, i.quantity])).toEqual([["Mléko", 3], ["Chléb", 4], ["Sůl", 1]]);
    undo();
    expect(list.get().map((i) => [i.name, i.quantity])).toEqual([["Mléko", 2], ["Chléb", 1]]);
  });
  it("dvakrát v jednom vložení se sečte a vrátí celé", () => {
    const list = guest([]);
    const { undo } = list.addItems([add("Sůl"), add("sůl", { quantity: 2 })]);
    expect(list.get().map((i) => i.quantity)).toEqual([3]);
    undo();
    expect(list.get()).toEqual([]);
  });
  it("hotovou položku nechá být a založí novou", () => {
    const list = guest([item(1, { name: "Mléko", done: true })]);
    expect(list.addItems([add("Mléko")]).results[0]!.kind).toBe("new");
    expect(list.get().map((i) => i.done)).toEqual([true, false]);
  });
  it("surovinu z jídla nezdvojí, víc kusů nebo výslovné přání přidá zvlášť", () => {
    const list = guest([item(1, { name: "Mléko", uses: [{ dish: "Koprovka", amount: 200, unit: "ml" }] })]);
    expect(list.addItems([add("mléko")]).results[0]!.kind).toBe("have");
    expect(list.get()).toHaveLength(1);
    list.addItems([add("mléko")], true);
    list.addItems([add("mléko", { quantity: 2 })]);
    expect(list.get().map((i) => [i.quantity, i.uses.length])).toEqual([[1, 1], [3, 0]]);
  });
  it("jiný obchod je jiný nákup, položka bez obchodu ho dostane", () => {
    const list = guest([item(1, { name: "Káva", store: "Albert" }), item(2, { name: "Sůl" })]);
    expect(list.addItems([add("Káva", { store: "Lidl" })]).results[0]!.kind).toBe("new");
    const { undo } = list.addItems([add("Sůl", { store: "Lidl" })]);
    expect(list.get()[1]).toMatchObject({ store: "Lidl", quantity: 2 });
    undo();
    expect(list.get()[1]).toMatchObject({ store: null, quantity: 1 });
  });
  it("drží nejvýš 99 kusů a 500 položek", () => {
    const list = guest([item(1, { name: "Voda", quantity: 98 })]);
    const { undo } = list.addItems([add("voda", { quantity: 5 })]);
    expect(list.get()[0]!.quantity).toBe(99);
    undo();
    expect(list.get()[0]!.quantity).toBe(98);
    const full = guest(Array.from({ length: 500 }, (_, i) => item(1, { id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, name: `v${i}` })));
    expect(full.addItems([add("Nová")]).results[0]!.kind).toBe("full");
    expect(full.get()).toHaveLength(500);
  });
});

/** Společný server dvou zařízení, který jde odpojit a pozdržet. */
function server(items: ListItem[]) {
  const state = { items, offline: new Set<number>(), gate: Promise.resolve() };
  const device = (id: number) => {
    const store = createListStore({ items }, async ({ save, remove }: Outbox): Promise<SyncReply> => {
      await state.gate;
      if (state.offline.has(id)) throw new Error("offline");
      state.items = overlay(state.items.filter((i) => !remove.includes(i.id)), { save, remove: [] });
      return { ok: true, items: state.items, channel: null, lists: null };
    });
    return { ...storeActions(store), store };
  };
  return { state, one: device(1), two: device(2) };
}
const uses = [{ dish: "Svíčková", amount: 20, unit: "g" as const }, { dish: "Řízek", amount: 40, unit: "g" as const }];

describe("vrácení a synchronizace", () => {
  const milk = item(1, { quantity: 4 });
  const flour = item(2, { uses });

  it("vrátí položku se stejným id, množstvím i jídly", async () => {
    const { state, one, two } = server([milk, flour]);
    const undo = one.removeItems([milk.id, flour.id]);
    await one.store.refresh();
    expect(state.items).toEqual([]);
    undo();
    await one.store.refresh(); await two.store.refresh();
    expect(two.store.get().items).toEqual([milk, flour]);
  });
  it("vrácení během odesílání smazání nepropadne", async () => {
    const { state, one } = server([milk]);
    let open = () => {};
    state.gate = new Promise((resolve) => (open = resolve));
    const undo = one.removeItems([milk.id]);
    undo();
    open();
    await vi.waitFor(() => expect(isEmpty(one.store.get().outbox)).toBe(true));
    expect(state.items).toEqual([milk]);
    expect(one.store.get().items).toEqual([milk]);
  });
  it("funguje offline a po připojení se dorovná", async () => {
    const { state, one } = server([milk]);
    state.offline.add(1);
    const undo = one.removeItems([milk.id]);
    await one.store.refresh();
    undo();
    await one.store.refresh();
    expect(one.store.get()).toMatchObject({ status: "offline", items: [milk] });
    state.offline.clear();
    await one.store.refresh();
    expect(state.items).toEqual([milk]);
  });
  it("nepřepíše položku, kterou mezitím vrátilo jiné zařízení", async () => {
    const { state, one, two } = server([milk]);
    const undo = one.removeItems([milk.id]);
    await one.store.refresh();
    two.updateItem(milk.id, { quantity: 9 });
    await two.store.refresh(); await one.store.refresh();
    undo();
    await one.store.refresh();
    expect(state.items).toEqual([{ ...milk, quantity: 9 }]);
  });
  it("jídlo vrátí k tomu, co z položky mezitím je", async () => {
    const { state, one, two } = server([flour]);
    const undo = one.removeUses(flour.id, ["Svíčková"]);
    await one.store.refresh(); await two.store.refresh();
    two.updateItem(flour.id, { done: true });
    await two.store.refresh(); await one.store.refresh();
    undo();
    await one.store.refresh();
    expect(state.items[0]).toMatchObject({ done: true, uses: [uses[1], uses[0]] });
  });
  it("vrácení přidání ubere jen svoje kusy", async () => {
    const { state, one, two } = server([milk]);
    const { undo } = one.addItems([add("v1", { quantity: 2 })]);
    await one.store.refresh(); await two.store.refresh();
    two.updateItem(milk.id, { quantity: 10 });
    await two.store.refresh(); await one.store.refresh();
    undo();
    await one.store.refresh();
    expect(state.items[0]!.quantity).toBe(8);
  });
});

describe("co člověk přidává často", () => {
  const today = "2026-12-29";
  const entry = (name: string, days: number, last: string): HistoryEntry => ({ name, category: "other", days, last });

  it("počítá dny, ne ťuknutí, a jednorázovou věc nenabízí", () => {
    let all = remember([], [add("Dárek"), add("Mléko")], "2026-12-20");
    all = remember(all, [add("mléko")], "2026-12-20");
    all = remember(all, [add("mléko")], today);
    expect(frequent(all, today)).toEqual([{ name: "mléko", category: "other", days: 2, last: today, gap: 9 }]);
  });
  it("novější zvyk předběhne starý", () => {
    expect(frequent([entry("Plenky", 6, "2026-05-01"), entry("Káva", 3, "2026-12-27")], today).map((e) => e.name)).toEqual(["Káva", "Plenky"]);
  });
  it("drží nejvýš 200 věcí", () => {
    expect(remember([], Array.from({ length: 300 }, (_, i) => add(`v${i}`)), today)).toHaveLength(200);
  });
  it("alergie, diety a nemám rád platí i pro vlastní historii", () => {
    const health = { allergies: ["milk" as const], diets: ["vegetarian" as const] };
    expect(healthConflicts("Jogurt bílý", health).allergens).toEqual(["milk"]);
    expect(healthConflicts("Šunka", health).diets).toEqual(["vegetarian"]);
    expect(healthConflicts("Rýže", health)).toEqual({ allergens: [], diets: [] });
    const dislikes = [{ label: "Cibule", kind: "ingredient" as const, ingredient: "onion" }, { label: "Guláš", kind: "dish" as const, ingredient: "beef" }];
    expect(["Cibule červená", "onion", "Hovězí", "Mléko"].map((n) => isDisliked(n, dislikes))).toEqual([true, true, false, false]);
  });
});
