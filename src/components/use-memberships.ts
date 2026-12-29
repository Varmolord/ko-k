import { useEffect, useSyncExternalStore } from "react";
import { answerInvite, getMemberships, type Membership } from "@/app/ucet/actions";
import { useUserData } from "@/components/user-data";
import { sharedLists } from "@/lib/offline-store";

/** Seznamy, které se mnou sdílí jiní lidé z aplikace. Drží se v paměti stránky, ať je nenačítá každá část zvlášť. */
const none: Membership[] = [];
let value = none;
let loadedAt = 0;
const listeners = new Set<() => void>();
const publish = (next: Membership[]) => {
  value = next;
  for (const notify of listeners) notify();
};
const FRESH = 20_000;

async function load(force = false) {
  if (!force && Date.now() - loadedAt < FRESH) return;
  loadedAt = Date.now();
  await getMemberships().then(publish, () => {});
}
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export function useMemberships() {
  const { account } = useUserData();
  const signedIn = account !== null && !account.needsTerms;
  const all = useSyncExternalStore(subscribe, () => value, () => none);
  useEffect(() => {
    if (!signedIn) return;
    void load();
    const visible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", visible);
    const timer = setInterval(visible, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      clearInterval(timer);
    };
  }, [signedIn]);
  return {
    invites: signedIn ? all.filter((m) => !m.accepted) : none,
    joined: signedIn ? all.filter((m) => m.accepted) : none,
    /** Přijmout, odmítnout, nebo odejít. */
    async answer(id: string, accept: boolean): Promise<boolean> {
      const { ok } = await answerInvite(id, accept).catch(() => ({ ok: false }));
      if (ok) {
        publish(accept ? value.map((m) => (m.id === id ? { ...m, accepted: true } : m)) : value.filter((m) => m.id !== id));
        if (!accept) await sharedLists.remove(id);
      }
      return ok;
    },
  };
}
