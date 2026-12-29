import { useMemo, useSyncExternalStore } from "react";
import { lastPrices, type KnownPrices } from "@/lib/basket";
import { purchaseLog } from "@/lib/purchase-log";

export const usePurchases = () => useSyncExternalStore(purchaseLog.subscribe, purchaseLog.get, purchaseLog.getServer);

/** Ceny z minulých nákupů. Ve vybraném obchodě mají přednost ceny z něj. */
export function usePrices(store: string | null = null): KnownPrices {
  const purchases = usePurchases();
  return useMemo(() => lastPrices(purchases, store), [purchases, store]);
}
