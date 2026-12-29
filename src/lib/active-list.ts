import { z } from "zod";

/** Který seznam má člověk právě otevřený. Platí pro zařízení a přidává se do něj odkudkoli z aplikace. */
const KEY = "kosik.seznam.v1";
const listeners = new Set<() => void>();
let memory: string | null = null;

export const activeList = {
  get(): string | null {
    try {
      return z.uuid().safeParse(localStorage.getItem(KEY)).data ?? null;
    } catch {
      return memory;
    }
  },
  /** null = hlavní seznam. */
  set(id: string | null) {
    memory = id;
    try {
      if (id) localStorage.setItem(KEY, id);
      else localStorage.removeItem(KEY);
    } catch {
      // Prohlížeč úložiště nepovolil, volba vydrží do zavření stránky.
    }
    for (const notify of listeners) notify();
  },
  subscribe(notify: () => void) {
    listeners.add(notify);
    window.addEventListener("storage", notify);
    return () => {
      listeners.delete(notify);
      window.removeEventListener("storage", notify);
    };
  },
};
