import { useLocale } from "next-intl";
import { useMoney } from "@/components/use-money";
import type { Coupon } from "@/lib/schemas";

export function useDiscountText() {
  const locale = useLocale();
  const money = useMoney();
  return (discount: Coupon["discount"]) =>
    discount.type === "percent"
      ? new Intl.NumberFormat(locale, { style: "percent" }).format(discount.value / 100)
      : money(discount.value);
}
