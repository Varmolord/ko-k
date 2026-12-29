import { z } from "zod";

/** Připomínka věcí, které nejspíš docházejí: nejvýš jednou denně a jde vypnout. */
const KEY = "kosik.pripominka.v1";
const schema = z.object({ day: z.iso.date().nullable(), off: z.boolean() });
type State = z.infer<typeof schema>;
const initial: State = { day: null, off: false };
const listeners = new Set<() => void>();
let raw: string | null = null;
let value = initial;

function set(next: State) {
  value = next;
  try {
    localStorage.setItem(KEY, (raw = JSON.stringify(next)));
  } catch {
    // Prohlížeč úložiště nepovolil, volba vydrží do zavření stránky.
  }
  for (const notify of listeners) notify();
}
export const restock = {
  get(): State {
    try {
      const next = localStorage.getItem(KEY);
      if (next !== raw) {
        raw = next;
        value = next ? schema.parse(JSON.parse(next)) : initial;
      }
    } catch {
      return value;
    }
    return value;
  },
  getServer: () => initial,
  asked: (day: string) => set({ ...restock.get(), day }),
  turn: (on: boolean) => set({ ...restock.get(), off: !on }),
  subscribe(notify: () => void) {
    listeners.add(notify);
    return () => void listeners.delete(notify);
  },
};
