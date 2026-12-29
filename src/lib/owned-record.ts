import { z } from "zod";
import { deviceRecord } from "./device-store";

/**
 * Šifrovaný záznam v zařízení, který patří hostovi (owner null), nebo jednomu účtu.
 * `owner` drží data stranou, aby se dvěma lidem na jednom počítači nespojila.
 */
export function ownedRecord<Shape extends z.ZodRawShape>(storageKey: string, shape: Shape, empty: z.output<z.ZodObject<Shape>>) {
  type Data = z.output<z.ZodObject<Shape>>;
  type Saved = { owner: string | null; data: Data };
  // Na disku je vlastník vedle dat, jak je ukládaly i starší verze.
  const record = deviceRecord(storageKey, z.looseObject({ owner: z.uuid().nullable() }));
  const schema = z.object(shape);
  const read = async (): Promise<Saved | null> => {
    const stored = await record.read();
    const data = stored && schema.safeParse(stored).data;
    return stored && data ? { owner: stored.owner, data } : null;
  };

  let viewer: string | null = null;
  let saved: Saved | null = null;
  let visible = empty;
  const listeners = new Set<() => void>();
  const publish = (next: Saved | null) => {
    saved = next;
    visible = next && next.owner === viewer ? next.data : empty;
    for (const notify of listeners) notify();
  };

  let queue: Promise<unknown> = Promise.resolve();
  /** Změny jdou po sobě a vždy nad čerstvým stavem, záznam může mít otevřený i jiné okno. */
  function edit(change: (current: Saved | null) => Saved | null): Promise<void> {
    const run = async () => {
      const current = (await read()) ?? saved;
      const next = change(current);
      publish(next);
      if (next !== current || !next) await record.write(next && { ...next.data, owner: next.owner });
    };
    const done = queue.then(run, run);
    queue = done;
    return done;
  }
  const load = () => void (queue = queue.then(async () => publish((await read()) ?? null)));

  return {
    get: () => visible,
    getServer: () => empty,
    /** Kdo se právě dívá. Offline stránka to bez účtu neví. */
    viewer: () => viewer,
    /** Jsou v zařízení data, která vznikla bez účtu? */
    hasGuestData: () => saved !== null && saved.owner === null,
    subscribe(notify: () => void) {
      listeners.add(notify);
      const changed = (e: StorageEvent) => {
        if (e.key === storageKey || e.key === null) load();
      };
      window.addEventListener("storage", changed);
      if (!saved) load();
      return () => {
        listeners.delete(notify);
        window.removeEventListener("storage", changed);
      };
    },
    setViewer(id: string | null) {
      viewer = id;
      publish(saved);
    },
    /** Bez přihlášení patří zápis tomu, čí záznam v zařízení je. */
    change: (update: (data: Data) => Data) =>
      edit((current) => {
        const mine = current && (viewer === null || current.owner === viewer) ? current : { owner: viewer, data: empty };
        const data = update(mine.data);
        return data === mine.data ? current : { ...mine, data };
      }),
    /** Host si založil účet nebo do něj data převedl: záznam jde s ním. */
    adopt: (owner: string, update: (data: Data) => Data = (d) => d) =>
      edit((current) => (current && current.owner === null ? { owner, data: update(current.data) } : current)),
    clearGuest: () => edit((current) => (current?.owner === null ? null : current)),
    clear: () => {
      saved = null;
      return edit(() => null);
    },
  };
}
