import { z } from "zod";

/** Rychlá tlačítka na úvodu. Výběr i pořadí si uživatel nastaví a zůstává v zařízení. */
export const shortcutSchema = z.enum(["cards", "compare", "deals", "cook", "scan", "craving", "coupons", "history", "receipt", "recipes", "pantry", "profile"]);
export type Shortcut = z.infer<typeof shortcutSchema>;
export const defaultShortcuts: Shortcut[] = ["cards", "compare", "deals", "cook"];

const KEY = "kosik.tlacitka.v1";
const listeners = new Set<() => void>();
let raw: string | null | undefined;
let value = defaultShortcuts;

export const shortcutStore = {
  get(): Shortcut[] {
    let next: string | null = null;
    try {
      next = localStorage.getItem(KEY);
    } catch {
      return value;
    }
    if (next !== raw) {
      raw = next;
      value = parseShortcuts(next);
    }
    return value;
  },
  set(next: Shortcut[]) {
    value = next;
    try {
      localStorage.setItem(KEY, (raw = JSON.stringify(next)));
    } catch {
      // Prohlížeč úložiště nepovolil, výběr vydrží do zavření stránky.
    }
    for (const notify of listeners) notify();
  },
  subscribe(notify: () => void) {
    listeners.add(notify);
    return () => void listeners.delete(notify);
  },
};

export function parseShortcuts(text: string | null): Shortcut[] {
  if (text === null) return defaultShortcuts;
  try {
    return [...new Set(z.array(shortcutSchema).max(20).parse(JSON.parse(text)))];
  } catch {
    return defaultShortcuts;
  }
}
