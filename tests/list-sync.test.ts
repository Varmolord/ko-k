import { describe, expect, it, vi } from "vitest";
import { itemActions } from "@/lib/item-actions";
import { findLink } from "@/lib/find-link";
import { createListStore, emptyOutbox, enqueue, isEmpty, overlay, type Outbox, type SyncReply } from "@/lib/list-sync";
import type { ListItem } from "@/lib/schemas";

const item = (n: number, over: Partial<ListItem> = {}): ListItem => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, name: `v${n}`, category: "other", quantity: 1, store: null, done: false, uses: [], listId: null, price: null, ...over,
});
const [a, b] = [item(1), item(2)];

/** Server v paměti, který jde odpojit. */
function server(items: ListItem[]) {
  const state = { items, online: true, calls: 0 };
  const transport = async ({ save, remove }: Outbox): Promise<SyncReply> => {
    state.calls++;
    await Promise.resolve();
    if (!state.online) throw new Error("offline");
    state.items = overlay(state.items, { save, remove });
    return { ok: true, items: state.items, channel: null, lists: null };
  };
  return { state, transport };
}

describe("fronta změn", () => {
  it("drží poslední stav položky a smazání zruší její úpravu", () => {
    const first = enqueue(emptyOutbox, { save: [a!, b!] });
    const second = enqueue(first, { save: [{ ...a!, done: true }] });
    expect(second.save.map((i) => [i.id, i.done])).toEqual([[b!.id, false], [a!.id, true]]);
    expect(enqueue(second, { remove: [a!.id] })).toEqual({ save: [b], remove: [a!.id] });
  });
  it("místní změny položí na stav ze serveru a drží pořadí", () => {
    expect(overlay([a!, b!], { save: [{ ...a!, done: true }, item(3)], remove: [b!.id] }).map((i) => i.name)).toEqual(["v1", "v3"]);
  });
});

describe("synchronizace seznamu", () => {
  it("bez spojení změny drží, po obnovení je odešle", async () => {
    const { state, transport } = server([a!]);
    const store = createListStore({ items: [a!] }, transport);
    state.online = false;
    store.change({ save: [{ ...a!, done: true }] });
    await store.refresh();
    expect(store.get()).toMatchObject({ status: "offline", items: [{ done: true }] });
    state.online = true;
    await store.refresh();
    expect(isEmpty(store.get().outbox)).toBe(true);
    expect(state.items[0]!.done).toBe(true);
  });
  it("změnu udělanou během odesílání neztratí", async () => {
    const { state, transport } = server([a!]);
    const store = createListStore({ items: [a!] }, transport);
    store.change({ save: [{ ...a!, quantity: 2 }] });
    store.change({ save: [{ ...a!, quantity: 3 }] });
    await vi.waitFor(() => expect(isEmpty(store.get().outbox)).toBe(true));
    expect(state.items[0]!.quantity).toBe(3);
    expect(store.get().items[0]!.quantity).toBe(3);
  });
  it("spojí změny dvou zařízení", async () => {
    const { state, transport } = server([a!, b!]);
    const one = createListStore({ items: [a!, b!] }, transport);
    const two = createListStore({ items: [a!, b!] }, transport);
    one.change({ save: [{ ...a!, done: true }] });
    two.change({ remove: [b!.id] });
    await one.refresh(); await two.refresh(); await one.refresh();
    expect(one.get().items).toEqual([{ ...a!, done: true }]);
    expect(two.get().items).toEqual(state.items);
  });
  it("neodeslané změny z minula převezme, novější mají přednost", async () => {
    const { state, transport } = server([a!, b!]);
    const store = createListStore({ items: [a!, b!], outbox: { save: [{ ...a!, quantity: 5 }], remove: [] } }, transport);
    store.adopt({ save: [{ ...a!, quantity: 2 }, { ...b!, done: true }], remove: [] });
    await store.refresh();
    expect(state.items.map((i) => [i.quantity, i.done])).toEqual([[5, false], [1, true]]);
  });
  it("zrušené sdílení ohlásí a změny neposílá dokola", async () => {
    const transport = vi.fn(async (): Promise<SyncReply> => ({ ok: false, gone: true }));
    const store = createListStore({ items: [a!] }, transport);
    store.change({ remove: [a!.id] });
    await store.refresh();
    expect(store.get().status).toBe("gone");
    expect(transport.mock.calls.length).toBeLessThanOrEqual(2);
  });
});

it("odebere surovinu jen pro vybrané jídlo, poslední ji smaže celou", () => {
  let items = [item(1, { uses: [{ dish: "Svíčková", amount: 20, unit: "g" }, { dish: "Řízek", amount: 40, unit: "g" }] })];
  const { removeUses } = itemActions(() => items, (c) => (items = overlay(items, { ...emptyOutbox, ...c })));
  removeUses(items[0]!.id, ["Svíčková"]);
  expect(items[0]!.uses.map((u) => u.dish)).toEqual(["Řízek"]);
  removeUses(items[0]!.id, ["Řízek"]);
  expect(items).toEqual([]);
});

it("ve sdíleném textu najde odkaz", () => {
  expect(findLink(null, "Sluchátka XY https://www.planeo.cz/x?a=1.", null)).toBe("https://www.planeo.cz/x?a=1");
  expect(findLink("javascript:alert(1)", "bez odkazu")).toBeNull();
  expect(findLink("https://a.cz/1", "https://b.cz/2")).toBe("https://a.cz/1");
});
