import { useEffect } from "react";
import { useUserData } from "@/components/user-data";
import { connectLive, type Live } from "@/lib/list-live";
import type { ListStore } from "@/lib/list-sync";

const POLL_LIVE = 60_000;
const POLL_FALLBACK = 15_000;

/** Drží otevřený seznam aktuální: zprávou o změně, a kdyby nedorazila, pravidelným dotazem. */
export function useLiveList(store: ListStore | null, channel: string | null) {
  const { realtime } = useUserData();
  useEffect(() => {
    if (!store) return;
    let live: Live | null = null;
    let closed = false;
    let last = Date.now();
    const refresh = () => {
      last = Date.now();
      void store.refresh();
    };
    if (realtime && channel) {
      connectLive(realtime, channel, refresh).then((next) => {
        if (closed) next.close();
        else live = next;
      }, () => {});
    }
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - last >= (live?.joined() ? POLL_LIVE : POLL_FALLBACK)) refresh();
    }, 3000);
    const visible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", visible);
    refresh();
    return () => {
      closed = true;
      live?.close();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [store, channel, realtime]);
}
