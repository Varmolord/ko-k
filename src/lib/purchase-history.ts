import { z } from "zod";
import { todayInPrague } from "./dates";
import { historyEntrySchema, remember, type HistoryEntry } from "./frequent";
import { ownedRecord } from "./owned-record";
import { itemKey } from "./shopping-list";
import type { ListItem } from "./schemas";

/** Co člověk na seznam přidává. Leží jen zašifrované v tomhle zařízení, na server nejde. */
const record = ownedRecord("kosik.historie.v1", { items: z.array(historyEntrySchema) }, { items: [] });

export const purchaseHistory = {
  get: () => record.get().items,
  getServer: () => record.getServer().items,
  subscribe: record.subscribe,
  setViewer: record.setViewer,
  /** Zapíše přidané věci a vrátí funkci, která zápis vezme zpátky. */
  remember(items: Pick<ListItem, "name" | "category">[]): () => void {
    if (items.length === 0 || typeof localStorage === "undefined") return () => {};
    const keys = new Set(items.map((i) => itemKey(i.name)));
    let before: HistoryEntry[] = [];
    void record.change((data) => {
      before = data.items.filter((e) => keys.has(itemKey(e.name)));
      return { items: remember(data.items, items, todayInPrague()) };
    });
    return () => void record.change((data) => ({ items: [...data.items.filter((e) => !keys.has(itemKey(e.name))), ...before] }));
  },
  /** "Teď ne": na tyhle věci se nezeptáme, dokud neuplyne další obvyklá doba. */
  snooze(names: string[], today: string) {
    const keys = new Set(names.map(itemKey));
    void record.change((data) => ({ items: data.items.map((e) => (keys.has(itemKey(e.name)) ? { ...e, asked: today } : e)) }));
  },
  adopt: (owner: string) => record.adopt(owner),
  clearGuest: record.clearGuest,
  clear: record.clear,
};
