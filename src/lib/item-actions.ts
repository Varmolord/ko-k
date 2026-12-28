import type { ListStore } from "./list-sync";
import type { ListItem } from "./schemas";
import { addDish, type Need } from "./shopping-list";

export type NewItem = Omit<ListItem, "id" | "done" | "uses">;
export type ItemPatch = Partial<Pick<ListItem, "quantity" | "done">>;
export type ItemActions = {
  addItem: (item: NewItem) => void;
  /** Přidá suroviny jídla a stejné suroviny sloučí. */
  addDish: (dish: string, needs: Need[]) => void;
  updateItem: (id: string, patch: ItemPatch) => void;
  removeItems: (ids: string[]) => void;
  /** Odebere surovinu jen pro vybraná jídla. Když žádné nezbude, zmizí celá. */
  removeUses: (id: string, dishes: string[]) => void;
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
  return {
    addItem: (input) => change({ save: [{ ...input, name: input.name.slice(0, 80), id: newId(), done: false, uses: [] }] }),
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
      if (!item) return;
      const uses = item.uses.filter((u) => !dishes.includes(u.dish));
      change(uses.length ? { save: [{ ...item, uses }] } : { remove: [id] });
    },
    removeItems: (ids) => {
      if (ids.length) change({ remove: ids });
    },
  };
}
export const storeActions = (store: ListStore) => itemActions(() => store.get().items, store.change);
