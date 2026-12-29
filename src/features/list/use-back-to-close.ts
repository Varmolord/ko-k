import { useCallback, useEffect, useRef } from "react";

const KEY = "kosikNakup";
const STORE = "kosik.obchod";
/** Vybraný obchod přežije obnovení stránky uprostřed nákupu, po zavření okna prohlížeče zmizí. */
export const shopStore = {
  get(): string | null {
    try {
      return sessionStorage.getItem(STORE);
    } catch {
      return null;
    }
  },
  set(store: string | null) {
    try {
      if (store) sessionStorage.setItem(STORE, store);
      else sessionStorage.removeItem(STORE);
    } catch {
      // Bez úložiště se po obnovení stránky jen nenabídne karta obchodu.
    }
  },
};
/** Po obnovení stránky, třeba když telefon aplikaci uspal, zůstává záznam v historii a režim se otevře znovu. */
export const wasOpen = (name: string) => typeof window !== "undefined" && window.history.state?.[KEY] === name;

/**
 * Tlačítko Zpět v telefonu zavře okno, ne stránku. Okno má v historii vlastní záznam a zavírá se vždycky
 * přes něj. Když `onBack` vrátí false, zavřelo se jen něco uvnitř a okno zůstává.
 */
export function useBackToClose(name: string, onBack: () => boolean) {
  const latest = useRef(onBack);
  const after = useRef<(() => void) | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    let open = true;
    mounted.current = true;
    const enter = () => window.history.pushState({ [KEY]: name }, "");
    if (!wasOpen(name)) enter();
    const back = () => {
      if (wasOpen(name)) return;
      if (!after.current && !latest.current()) return enter();
      open = false;
      if (after.current) after.current();
    };
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      mounted.current = false;
      // Okno zmizelo jinak než tlačítkem Zpět. Vývojový režim ho jen odpojí a hned připojí, proto počkáme.
      setTimeout(() => {
        if (open && !mounted.current && wasOpen(name)) window.history.back();
      });
    };
  }, [name]);
  /** Zavře okno a teprve potom udělá `then`. */
  return useCallback((then: () => void) => {
    after.current = then;
    window.history.back();
  }, []);
}
