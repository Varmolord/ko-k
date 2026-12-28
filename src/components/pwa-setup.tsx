"use client";

import { useEffect } from "react";
import type { Locale, Theme } from "@/i18n/config";

type InstallEvent = Event & { prompt: () => Promise<void> };
let install: InstallEvent | null = null;
const listeners = new Set<() => void>();
const set = (event: InstallEvent | null) => {
  install = event;
  for (const notify of listeners) notify();
};

/** Nabídka instalace od prohlížeče. Přijde brzy po načtení, návod ji potřebuje později. */
export const installPrompt = {
  get: () => install,
  subscribe(notify: () => void) {
    listeners.add(notify);
    return () => void listeners.delete(notify);
  },
  async show() {
    await install?.prompt();
    set(null);
  },
};

/** Zapne offline režim a řekne service workeru, jakou kopii má mít připravenou. */
export function PwaSetup({ locale, theme }: { locale: Locale; theme: Theme }) {
  useEffect(() => {
    const keep = (event: Event) => {
      event.preventDefault();
      set(event as InstallEvent);
    };
    const installed = () => set(null);
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || window.location.pathname === "/offline") return;
    navigator.serviceWorker.register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then((r) => r.active?.postMessage({ type: "prepare", version: process.env.NEXT_PUBLIC_BUILD, locale, theme }))
      .catch(() => {});
  }, [locale, theme]);
  return null;
}
