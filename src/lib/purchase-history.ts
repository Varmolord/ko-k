import { z } from "zod";
import { todayInPrague } from "./dates";
import { deviceRecord } from "./device-store";
import { historyEntrySchema, remember, type HistoryEntry } from "./frequent";
import { itemKey } from "./shopping-list";
import type { ListItem } from "./schemas";

/**
 * Co člověk na seznam přidává. Leží jen zašifrované v tomhle zařízení, na server nejde.
 * `owner` drží stranou historii hosta a účtu, aby se dvěma lidem na jednom počítači nespojily.
 */
const record = deviceRecord("kosik.historie.v1", z.object({ owner: z.uuid().nullable(), items: z.array(historyEntrySchema) }));
type Saved = NonNullable<Awaited<ReturnType<typeof record.read>>>;

const none: HistoryEntry[] = [];
let viewer: string | null = null;
let saved: Saved | null = null;
let visible = none;
const listeners = new Set<() => void>();
const publish = (next: Saved | null) => {
  saved = next;
  visible = next && next.owner === viewer ? next.items : none;
  for (const notify of listeners) notify();
};

let queue: Promise<unknown> = Promise.resolve();
/** Změny jdou po sobě a vždy nad čerstvým stavem, historii může mít otevřenou i jiné okno. */
function change(edit: (current: Saved | null) => Saved | null): Promise<void> {
  const run = async () => {
    const current = (await record.read()) ?? saved;
    const next = edit(current);
    publish(next);
    if (next !== current || !next) await record.write(next);
  };
  const done = queue.then(run, run);
  queue = done;
  return done;
}
const load = () => void (queue = queue.then(async () => publish((await record.read()) ?? null)));

export const purchaseHistory = {
  get: () => visible,
  getServer: () => none,
  subscribe(notify: () => void) {
    listeners.add(notify);
    const changed = (e: StorageEvent) => {
      if (e.key === record.storageKey || e.key === null) load();
    };
    window.addEventListener("storage", changed);
    if (!saved) load();
    return () => {
      listeners.delete(notify);
      window.removeEventListener("storage", changed);
    };
  },
  /** Kdo se dívá: účet, nebo host (null). */
  setViewer(id: string | null) {
    viewer = id;
    publish(saved);
  },
  /** Zapíše přidané věci a vrátí funkci, která zápis vezme zpátky. */
  remember(items: Pick<ListItem, "name" | "category">[]): () => void {
    if (items.length === 0 || typeof localStorage === "undefined") return () => {};
    const keys = new Set(items.map((i) => itemKey(i.name)));
    let before: HistoryEntry[] = [];
    void change((current) => {
      // Offline stránka neví, kdo je přihlášený. Zápis patří tomu, čí historie v zařízení je.
      const mine = current && (viewer === null || current.owner === viewer) ? current : { owner: viewer, items: none };
      before = mine.items.filter((e) => keys.has(itemKey(e.name)));
      return { ...mine, items: remember(mine.items, items, todayInPrague()) };
    });
    return () => void change((current) => current && { ...current, items: [...current.items.filter((e) => !keys.has(itemKey(e.name))), ...before] });
  },
  /** Host si založil účet nebo do něj data převedl: historie jde s ním. */
  adopt: (owner: string) => change((current) => (current && current.owner === null ? { ...current, owner } : current)),
  clearGuest: () => change((current) => (current?.owner === null ? null : current)),
  clear: () => {
    saved = null;
    return change(() => null);
  },
};
