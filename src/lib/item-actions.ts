import type { ListStore } from "./list-sync";
import { purchaseHistory } from "./purchase-history";
import { MAX_ITEMS_TOTAL, type ItemUse, type ListItem, type PurchasedItem } from "./schemas";
import { addDish, mergeItems, undoAdd, type Added, type Need, type NewItem } from "./shopping-list";

export type ItemPatch = Partial<Pick<ListItem, "name" | "category" | "quantity" | "store" | "done" | "listId" | "price">>;
/** Vrátí poslední krok. Počítá s tím, že se seznam mezitím mohl změnit na jiném zařízení. */
export type Undo = () => void;
export type AddOutcome = { results: Added[]; undo: Undo };
export type ItemActions = {
  /** Přidá věci. Co na seznamu už čeká, nezdvojí, pokud o to `separate` výslovně nepožádá. */
  addItems: (items: NewItem[], separate?: boolean) => AddOutcome;
  /** Přidá suroviny jídla a stejné suroviny sloučí. */
  addDish: (dish: string, needs: Need[]) => void;
  /** Vrátí na seznam věci z historie i s jídly, ke kterým byly. */
  addAgain: (items: PurchasedItem[]) => Undo;
  updateItem: (id: string, patch: ItemPatch) => void;
  removeItems: (ids: string[]) => Undo;
  /** Odškrtne nebo vrátí víc věcí naráz. */
  setDone: (ids: string[], done: boolean) => Undo;
  /** Odebere surovinu jen pro vybraná jídla. Když žádné nezbude, zmizí celá. */
  removeUses: (id: string, dishes: string[]) => Undo;
};

export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // randomUUID chybí na http adresách v místní síti.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/** Úpravy seznamu nad libovolným úložištěm: prohlížeč hosta, účet i sdílený odkaz. */
type Change = (c: { save?: ListItem[]; remove?: string[] }) => void;
export function itemActions(all: () => ListItem[], change: Change, listId: string | null = null): ItemActions {
  const get = () => all().filter((i) => i.listId === listId);
  const max = () => Math.min(500, MAX_ITEMS_TOTAL - all().length + get().length);
  /** Nové položky patří na právě otevřený seznam. */
  const here = (items: ListItem[]) => items.map((i) => (i.listId === listId ? i : { ...i, listId }));
  /** Smazané položky vrátí se stejným id. Co už zpátky je, třeba úpravou z jiného telefonu, nepřepíše. */
  const restore = (removed: ListItem[]) => {
    const missing = removed.filter((r) => !all().some((i) => i.id === r.id));
    if (missing.length) change({ save: missing });
  };
  const removeItems = (ids: string[]): Undo => {
    const removed = get().filter((i) => ids.includes(i.id));
    if (removed.length) change({ remove: removed.map((i) => i.id) });
    return () => restore(removed);
  };
  return {
    addItems: (inputs, separate) => {
      const { results, changed } = mergeItems(get(), inputs, newId, separate, max());
      if (changed.length) change({ save: here(changed) });
      const forget = purchaseHistory.remember(results.filter((r) => r.kind !== "full").map((r) => r.item));
      return {
        results,
        undo: () => {
          const back = undoAdd(get(), results);
          if (back.save.length + back.remove.length) change(back);
          forget();
        },
      };
    },
    addDish: (dish, needs) => {
      const { changed } = addDish(get(), dish, needs, newId, max());
      if (changed.length) change({ save: here(changed) });
    },
    addAgain: (items) => {
      const before = new Map(get().map((i) => [i.id, i]));
      const plain = items.filter((i) => i.uses.length === 0).map(({ name, category, quantity }) => ({ name, category, quantity, store: null }));
      const saved = new Map<string, ListItem>();
      let list = get();
      const apply = (changed: ListItem[]) => {
        for (const item of here(changed)) saved.set(item.id, item);
        list = [...list.map((i) => saved.get(i.id) ?? i), ...here(changed).filter((c) => !list.some((i) => i.id === c.id))];
      };
      apply(mergeItems(list, plain, newId, false, max()).changed);
      for (const dish of new Set(items.flatMap((i) => i.uses.map((u) => u.dish)))) {
        apply(addDish(list, dish, items.flatMap(({ name, category, uses }) => uses.filter((u) => u.dish === dish).map(({ amount, unit }) => ({ name, category, amount, unit }))), newId, max()).changed);
      }
      if (saved.size) change({ save: [...saved.values()] });
      return () => {
        const now = new Set(get().map((i) => i.id));
        change({
          save: [...saved.keys()].flatMap((id) => (now.has(id) ? before.get(id) ?? [] : [])),
          remove: [...saved.keys()].filter((id) => now.has(id) && !before.has(id)),
        });
      };
    },
    updateItem: (id, patch) => {
      // Ze všech seznamů: vrácení přesunu mění věc, která už je jinde.
      const current = all().find((i) => i.id === id);
      if (current) change({ save: [{ ...current, ...patch }] });
    },
    removeUses: (id, dishes) => {
      const item = get().find((i) => i.id === id);
      if (!item) return () => {};
      const uses = item.uses.filter((u) => !dishes.includes(u.dish));
      if (!uses.length) return removeItems([id]);
      change({ save: [{ ...item, uses, price: null }] });
      const taken = item.uses.filter((u) => dishes.includes(u.dish));
      const same = (a: ItemUse) => (b: ItemUse) => a.dish === b.dish && a.unit === b.unit;
      return () => {
        const current = get().find((i) => i.id === id);
        if (!current) return restore([{ ...item, uses: taken }]);
        change({ save: [{ ...current, uses: [...current.uses, ...taken.filter((u) => !current.uses.some(same(u)))].slice(0, 20), price: current.price ?? item.price }] });
      };
    },
    removeItems,
    setDone: (ids, done) => {
      const set = (wanted: string[], value: boolean) => {
        const save = get().filter((i) => wanted.includes(i.id) && i.done !== value).map((i) => ({ ...i, done: value }));
        if (save.length) change({ save });
        return save.map((i) => i.id);
      };
      const changed = set(ids, done);
      return () => void set(changed, !done);
    },
  };
}
export const storeActions = (store: ListStore, listId: string | null = null) => itemActions(() => store.get().items, store.change, listId);
