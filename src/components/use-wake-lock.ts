import { useEffect } from "react";

/** Displej nezhasne, dokud je komponenta na stránce. Zámek se po návratu do aplikace musí vzít znovu. */
export function useWakeLock(on = true) {
  useEffect(() => {
    if (!on) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;
    const keepAwake = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      const next = await navigator.wakeLock.request("screen").catch(() => null);
      if (active) lock = next;
      else void next?.release();
    };
    void keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release();
    };
  }, [on]);
}
