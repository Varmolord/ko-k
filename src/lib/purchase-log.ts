import { z } from "zod";
import { newestFirst } from "./basket";
import { ownedRecord } from "./owned-record";
import { purchaseSchema, type Purchase } from "./schemas";

export const MAX_PURCHASES = 200;
export const purchaseRequestSchema = z.object({
  user: z.uuid(),
  /** Smazat nejdřív celou historii. */
  clear: z.boolean(),
  save: z.array(purchaseSchema).max(MAX_PURCHASES),
  remove: z.array(z.uuid()).max(1000),
});
export const purchaseReplySchema = z.object({ purchases: z.array(purchaseSchema) });

/**
 * Historie nákupů. Zapisuje se nejdřív do zařízení, protože se nákup dokončuje v obchodě,
 * často bez signálu. S účtem se pak dorovná se serverem.
 */
const record = ownedRecord("kosik.nakupy.v1", {
  items: z.array(purchaseSchema),
  /** Co server ještě neví. */
  unsent: z.array(z.uuid()), removed: z.array(z.uuid()), cleared: z.boolean(),
}, { items: [], unsent: [], removed: [], cleared: false });
type Data = ReturnType<typeof record.get>;

const waiting = (d: Data) => d.cleared || d.unsent.length + d.removed.length > 0;
const without = (list: string[], ids: string[]) => list.filter((id) => !ids.includes(id));
const trim = (items: Purchase[]) => newestFirst(items).slice(0, MAX_PURCHASES);

let queue: Promise<void> = Promise.resolve();
async function run() {
  // Prázdná změna počká, až se záznam načte ze zařízení.
  await record.change((d) => d);
  const user = record.viewer();
  const sent = record.get();
  // Data z doby bez účtu nejdřív čekají na rozhodnutí, jestli do něj patří.
  if (!user || record.hasGuestData()) return;
  const response = await fetch("/api/nakupy", {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({ user, clear: sent.cleared, save: sent.items.filter((p) => sent.unsent.includes(p.id)), remove: sent.removed }),
  });
  // Nepřečtená odpověď by držela spojení otevřené.
  if (!response.ok) return void (await response.body?.cancel());
  const { purchases } = purchaseReplySchema.parse(await response.json());
  if (record.viewer() !== user) return;
  await record.change((now) => {
    // Co se změnilo během odesílání, má přednost a odejde příště.
    const before = new Map(sent.items.map((p) => [p.id, JSON.stringify(p)]));
    const changed = now.items.filter((p) => now.unsent.includes(p.id) && before.get(p.id) !== JSON.stringify(p));
    const removed = without(now.removed, sent.removed);
    if (now.cleared && !sent.cleared) return now;
    const skip = new Set([...changed.map((p) => p.id), ...removed]);
    return { items: trim([...changed, ...purchases.filter((p) => !skip.has(p.id))]), unsent: changed.map((p) => p.id), removed, cleared: false };
  });
}

export const purchaseLog = {
  get: () => record.get().items,
  getServer: () => record.getServer().items,
  subscribe: record.subscribe,
  setViewer: record.setViewer,
  hasGuestData: record.hasGuestData,
  pending: () => waiting(record.get()),
  /** Přidá nebo přepíše nákup. */
  async save(purchase: Purchase) {
    await record.change((d) => ({ ...d, items: trim([purchase, ...d.items.filter((p) => p.id !== purchase.id)]), unsent: [...without(d.unsent, [purchase.id]), purchase.id] }));
    void purchaseLog.sync();
  },
  async remove(id: string) {
    await record.change((d) => ({ ...d, items: d.items.filter((p) => p.id !== id), unsent: without(d.unsent, [id]), removed: [...without(d.removed, [id]), id].slice(-1000) }));
    void purchaseLog.sync();
  },
  async clearAll() {
    await record.change(() => ({ items: [], unsent: [], removed: [], cleared: true }));
    void purchaseLog.sync();
  },
  /** Host nemá kam odesílat. Bez spojení nebo bez tabulky v databázi změny počkají v zařízení. */
  sync(): Promise<void> {
    if (!record.viewer()) return Promise.resolve();
    queue = queue.then(run).catch(() => {});
    return queue;
  },
  adopt: (owner: string) => record.adopt(owner, (d) => ({ items: d.items, unsent: d.items.map((p) => p.id), removed: [], cleared: false })),
  clearGuest: record.clearGuest,
  clear: record.clear,
};
