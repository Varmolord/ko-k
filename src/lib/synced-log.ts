import { z } from "zod";
import { ownedRecord } from "./owned-record";

/** Tvar požadavku a odpovědi pro záznamy, které vznikají v zařízení a s účtem se dorovnají se serverem. */
export const syncedRequest = <S extends z.ZodType>(item: S, max: number) => z.object({
  user: z.uuid(),
  /** Smazat nejdřív všechno. */
  clear: z.boolean(),
  save: z.array(item).max(max),
  remove: z.array(z.uuid()).max(1000),
});

const without = (list: string[], ids: string[]) => list.filter((id) => !ids.includes(id));

/**
 * Zapisuje se nejdřív do zařízení, často bez signálu, a s účtem se pak dorovná.
 * Bez spojení nebo bez tabulky v databázi změny počkají v zařízení.
 */
export function syncedLog<T extends { id: string }>({ storageKey, schema, endpoint, trim }: {
  storageKey: string; schema: z.ZodType<T>; endpoint: string;
  /** Pořadí a nejvyšší počet. */
  trim: (items: T[]) => T[];
}) {
  type Data = { items: T[]; unsent: string[]; removed: string[]; cleared: boolean };
  const empty: Data = { items: [], unsent: [], removed: [], cleared: false };
  const shape = { items: z.array(schema), /** Co server ještě neví. */ unsent: z.array(z.uuid()), removed: z.array(z.uuid()), cleared: z.boolean() };
  const record = ownedRecord(storageKey, shape, empty);
  const reply = z.object({ items: z.array(schema) });

  let queue: Promise<void> = Promise.resolve();
  async function run() {
    // Prázdná změna počká, až se záznam načte ze zařízení.
    await record.change((d) => d);
    const user = record.viewer();
    const sent = record.get();
    // Data z doby bez účtu nejdřív čekají na rozhodnutí, jestli do něj patří.
    if (!user || record.hasGuestData()) return;
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({ user, clear: sent.cleared, save: sent.items.filter((p) => sent.unsent.includes(p.id)), remove: sent.removed }),
    });
    // Nepřečtená odpověď by držela spojení otevřené.
    if (!response.ok) return void (await response.body?.cancel());
    const { items } = reply.parse(await response.json());
    if (record.viewer() !== user) return;
    await record.change((now) => {
      if (now.cleared && !sent.cleared) return now;
      // Co se změnilo během odesílání, má přednost a odejde příště.
      const before = new Map(sent.items.map((p) => [p.id, JSON.stringify(p)]));
      const changed = now.items.filter((p) => now.unsent.includes(p.id) && before.get(p.id) !== JSON.stringify(p));
      const removed = without(now.removed, sent.removed);
      const skip = new Set([...changed.map((p) => p.id), ...removed]);
      return { items: trim([...changed, ...items.filter((p) => !skip.has(p.id))]), unsent: changed.map((p) => p.id), removed, cleared: false };
    });
  }

  const log = {
    get: () => record.get().items,
    getServer: () => record.getServer().items,
    subscribe: record.subscribe,
    setViewer: record.setViewer,
    hasGuestData: record.hasGuestData,
    pending: () => {
      const d = record.get();
      return d.cleared || d.unsent.length + d.removed.length > 0;
    },
    /** Přidá nebo přepíše záznam. */
    save: (item: T) => log.change([item], []),
    remove: (id: string) => log.change([], [id]),
    /** Víc změn najednou, odejdou jedním požadavkem. */
    async change(items: T[], remove: string[]) {
      const ids = items.map((i) => i.id);
      const gone = new Set([...ids, ...remove]);
      await record.change((d) => ({
        ...d, items: trim([...items, ...d.items.filter((p) => !gone.has(p.id))]),
        unsent: [...without(d.unsent, [...gone]), ...ids], removed: [...without(d.removed, [...gone]), ...remove].slice(-1000),
      }));
      void log.sync();
    },
    async clearAll() {
      await record.change(() => ({ items: [], unsent: [], removed: [], cleared: true }));
      void log.sync();
    },
    /** Host nemá kam odesílat. */
    sync(): Promise<void> {
      if (!record.viewer()) return Promise.resolve();
      queue = queue.then(run).catch(() => {});
      return queue;
    },
    adopt: (owner: string) => record.adopt(owner, (d) => ({ items: d.items, unsent: d.items.map((p) => p.id), removed: [], cleared: false })),
    clearGuest: record.clearGuest,
    clear: record.clear,
  };
  return log;
}
