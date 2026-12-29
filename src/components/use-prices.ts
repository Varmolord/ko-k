import { useMemo, useSyncExternalStore } from "react";
import { lastPrices, type KnownPrices } from "@/lib/basket";
import { purchaseLog } from "@/lib/purchase-log";

export const usePurchases = () => useSyncExternalStore(purchaseLog.subscribe, purchaseLog.get, purchaseLog.getServer);

/** Ceny z minulých nákupů v tomhle zařízení nebo účtu. */
export function usePrices(): KnownPrices {
  const purchases = usePurchases();
  return useMemo(() => lastPrices(purchases), [purchases]);
}
