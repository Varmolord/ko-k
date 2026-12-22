import { useLocale } from "next-intl";
import { useMemo } from "react";

/** Částky v Kč podle jazyka. */
export function useMoney() {
  const locale = useLocale();
  return useMemo(() => {
    const whole = new Intl.NumberFormat(locale, { style: "currency", currency: "CZK", maximumFractionDigits: 0 });
    const exact = new Intl.NumberFormat(locale, { style: "currency", currency: "CZK" });
    return (value: number) => (Number.isInteger(value) ? whole : exact).format(value);
  }, [locale]);
}
