import type { ListStore } from "./list-sync";
import { purchaseHistory } from "./purchase-history";
import type { ItemUse, ListItem } from "./schemas";
import { addDish, mergeItems, undoAdd, type Added, type Need, type NewItem } from "./shopping-list";

export type ItemPatch = Partial<Pick<ListItem, "name" | "category" | "quantity" | "store" | "done">>;
/** Vrátí poslední krok. Počítá s tím, že se seznam mezitím mohl změnit na jiném zařízení. */
export type Undo = () => void;
export type AddOutcome = { results: Added[]; undo: Undo };
export type ItemActions = {
  /** Přidá věci. Co na seznamu už čeká, nezdvojí, pokud o to `separate` výslovně nepožádá. */
  addItems: (items: NewItem[], separate?: boolean) => AddOutcome;
  /** Přidá suroviny jídla a stejné suroviny sloučí. */
  addDish: (dish: string, needs: Need[]) => void;
  updateItem: (id: string, patch: ItemPatch) => void;
  removeItems: (ids: string[]) => Undo;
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
export function itemActions(get: () => ListItem[], change: (c: { save?: ListItem[]; remove?: string[] }) => void): ItemActions {
  /** Smazané položky vrátí se stejným id. Co už zpátky je, třeba úpravou z jiného telefonu, nepřepíše. */
  const restore = (removed: ListItem[]) => {
    const missing = removed.filter((r) => !get().some((i) => i.id === r.id));
    if (missing.length) change({ save: missing });
  };
  const removeItems = (ids: string[]): Undo => {
    const removed = get().filter((i) => ids.includes(i.id));
    if (removed.length) change({ remove: removed.map((i) => i.id) });
    return () => restore(removed);
  };
  return {
    addItems: (inputs, separate) => {
      const { results, changed } = mergeItems(get(), inputs, newId, separate);
      if (changed.length) change({ save: changed });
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
      const { changed } = addDish(get(), dish, needs, newId);
      if (changed.length) change({ save: changed });
    },
    updateItem: (id, patch) => {
      const current = get().find((i) => i.id === id);
      if (current) change({ save: [{ ...current, ...patch }] });
    },
    removeUses: (id, dishes) => {
      const item = get().find((i) => i.id === id);
      if (!item) return () => {};
      const uses = item.uses.filter((u) => !dishes.includes(u.dish));
      if (!uses.length) return removeItems([id]);
      change({ save: [{ ...item, uses }] });
      const taken = item.uses.filter((u) => dishes.includes(u.dish));
      const same = (a: ItemUse) => (b: ItemUse) => a.dish === b.dish && a.unit === b.unit;
      return () => {
        const current = get().find((i) => i.id === id);
        if (!current) return restore([{ ...item, uses: taken }]);
        change({ save: [{ ...current, uses: [...current.uses, ...taken.filter((u) => !current.uses.some(same(u)))].slice(0, 20) }] });
      };
    },
    removeItems,
  };
}
export const storeActions = (store: ListStore) => itemActions(() => store.get().items, store.change);
