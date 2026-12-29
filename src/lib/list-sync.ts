import { MAX_ITEMS_TOTAL, type ListItem, type UserList } from "./schemas";

/** Změny, které ještě nejsou na serveru. U každé položky platí poslední stav. */
export type Outbox = { save: ListItem[]; remove: string[] };
export const emptyOutbox: Outbox = { save: [], remove: [] };
export const isEmpty = (o: Outbox) => o.save.length + o.remove.length === 0;

export function enqueue(outbox: Outbox, change: Partial<Outbox>): Outbox {
  const save = change.save ?? [];
  const remove = change.remove ?? [];
  const touched = new Set([...save.map((i) => i.id), ...remove]);
  return {
    save: [...outbox.save.filter((i) => !touched.has(i.id)), ...save],
    remove: [...outbox.remove.filter((id) => !touched.has(id)), ...remove],
  };
}

/** Stav ze serveru s místními změnami navrch. Drží pořadí, nové položky jdou na konec. */
export function overlay(items: ListItem[], outbox: Outbox): ListItem[] {
  const changed = new Map(outbox.save.map((i) => [i.id, i]));
  const removed = new Set(outbox.remove);
  const kept = items.filter((i) => !removed.has(i.id)).map((i) => changed.get(i.id) ?? i);
  const known = new Set(items.map((i) => i.id));
  return [...kept, ...outbox.save.filter((i) => !known.has(i.id))].slice(0, MAX_ITEMS_TOTAL);
}

/** Co po odeslání zbývá: jen to, co se mezitím změnilo znovu. */
export function settle(outbox: Outbox, sent: Outbox): Outbox {
  const done = new Set(sent.save);
  const gone = new Set(sent.remove);
  return { save: outbox.save.filter((i) => !done.has(i)), remove: outbox.remove.filter((id) => !gone.has(id)) };
}

export type SyncReply = { ok: true; items: ListItem[]; channel: string | null; lists: UserList[] | null } | { ok: false; gone: boolean };
/** Pošle změny a vrátí aktuální seznam. Bez spojení vyhodí výjimku. */
export type Transport = (outbox: Outbox) => Promise<SyncReply>;
export type ListState = {
  items: ListItem[];
  outbox: Outbox;
  /** "offline": server neodpověděl, změny čekají. "refused": odmítl je. "gone": sdílení skončilo. */
  status: "ok" | "offline" | "refused" | "gone";
  channel: string | null;
  /** Další seznamy účtu. null = databáze je ještě neumí, nebo jde o sdílený odkaz. */
  lists: UserList[] | null;
};

/** Seznam, který se mění hned a na server se dorovná, jakmile to jde. */
export function createListStore(initial: Pick<ListState, "items"> & Partial<ListState>, transport: Transport) {
  let state: ListState = { outbox: emptyOutbox, status: "ok", channel: null, lists: null, ...initial };
  let running: Promise<void> | null = null;
  let again = false;
  const listeners = new Set<() => void>();
  const update = (patch: Partial<ListState>) => {
    state = { ...state, ...patch };
    for (const notify of listeners) notify();
  };

  const run = async () => {
    do {
      again = false;
      const sent = state.outbox;
      try {
        const reply = await transport(sent);
        if (reply.ok) {
          const outbox = settle(state.outbox, sent);
          update({ outbox, items: overlay(reply.items, outbox), status: "ok", channel: reply.channel, lists: reply.lists });
        } else update({ status: reply.gone ? "gone" : "refused" });
      } catch {
        update({ status: "offline" });
      }
    } while (again && state.status === "ok");
  };
  const refresh = (): Promise<void> => {
    if (running) again = true;
    else running = run().finally(() => (running = null));
    return running!;
  };

  return {
    get: () => state,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => void listeners.delete(notify);
    },
    change(change: Partial<Outbox>) {
      const outbox = enqueue(state.outbox, change);
      update({ outbox, items: overlay(state.items, outbox) });
      void refresh();
    },
    /** Změny z minulého spuštění, které se nestihly odeslat. Novější místní změny mají přednost. */
    adopt(saved: Outbox) {
      const outbox = enqueue(saved, state.outbox);
      update({ outbox, items: overlay(state.items, outbox) });
      void refresh();
    },
    replace: (items: ListItem[], lists: UserList[] | null) => update({ items: overlay(items, state.outbox), lists }),
    setLists: (lists: UserList[]) => update({ lists }),
    refresh,
  };
}
export type ListStore = ReturnType<typeof createListStore>;
