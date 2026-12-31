import { purchaseHistory } from "./purchase-history";
import { purchaseLog } from "./purchase-log";
import { pantryBook } from "./pantry-book";
import { recipeBook } from "./recipe-book";
import { emptyUserData, userDataSchema, type UserData } from "./schemas";

/** Data hosta zůstávají jen v jeho prohlížeči, na server se neposílají. */
const KEY = "kosik.guest.v2";
const listeners = new Set<() => void>();
let raw: string | null | undefined;
let value: UserData = emptyUserData;
/** Záloha pro prohlížeče, které úložiště zakazují: data vydrží do zavření stránky. */
let memory: string | null = null;

function read(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export const guestStore = {
  get(): UserData {
    const next = read();
    if (next !== raw) {
      raw = next;
      try {
        value = next ? userDataSchema.parse(JSON.parse(next)) : emptyUserData;
      } catch {
        value = emptyUserData;
      }
    }
    return value;
  },
  set(data: UserData | null) {
    // Historie hosta patří k jeho datům. Po převodu do účtu už je zapsaná na účet a zůstane.
    if (!data) {
      void purchaseHistory.clearGuest();
      void purchaseLog.clearGuest();
      void recipeBook.clearGuest();
      void pantryBook.clearGuest();
    }
    const text = data && JSON.stringify(userDataSchema.parse(data));
    memory = null;
    try {
      if (text) localStorage.setItem(KEY, text);
      else localStorage.removeItem(KEY);
    } catch {
      memory = text;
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
