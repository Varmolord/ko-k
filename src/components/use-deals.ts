import { useUserData } from "@/components/user-data";
import { bestDeal, type Deal, type WalletCoupon } from "@/lib/deals";
import type { CompareItem } from "@/lib/schemas";

/** Slevy z peněženky pro produkty v porovnávači. */
export function useDeals() {
  const { wallet, today } = useUserData();
  const coupons = wallet.filter((i): i is WalletCoupon => i.kind === "coupon");
  const dealOf = (item: CompareItem): Deal | null => bestDeal(item, coupons, today);
  /** Produkt s cenou po slevě, když jde ověřit, že sleva platí. */
  const withDeal = (item: CompareItem): CompareItem => {
    const deal = dealOf(item);
    return deal?.state === "applied" ? { ...item, price: deal.price } : item;
  };
  return { dealOf, withDeal };
}
