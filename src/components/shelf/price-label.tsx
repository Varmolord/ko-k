import { useLocale, useTranslations } from "next-intl";
import { useMoney } from "@/components/use-money";
import { discountPercent, unitPrice } from "@/lib/pricing";
import type { Product } from "@/lib/schemas";
import { cn } from "@/lib/utils";

type Priced = Pick<Product, "price" | "previousPrice" | "amount">;

/** Regálová cenovka. Žlutá jen tehdy, když jde o skutečné zlevnění. */
export function PriceLabel({ product, className }: { product: Priced; className?: string }) {
  const t = useTranslations("common");
  const locale = useLocale();
  const money = useMoney();
  const { price, previousPrice, amount } = product;
  const discount = discountPercent(price, previousPrice);
  const unit = unitPrice(price, amount);

  return (
    <div
      className={cn(
        "font-label rounded-sm px-2.5 pt-1.5 pb-1 leading-none text-paper-ink shadow-[0_1px_0_rgba(0,0,0,.25)]",
        discount ? "bg-paper-sale" : "bg-paper",
        className,
      )}
    >
      {price === null ? (
        <p className="py-2 text-xl font-semibold">{t("priceUnknown")}</p>
      ) : (
        <>
          <p className="flex items-start gap-2">
            <span className="sr-only">{money(price)}</span>
            <span aria-hidden className="flex items-start text-[2.75rem] font-extrabold tracking-tight">
              {Math.floor(price)}
              <span className="mt-0.5 ml-0.5 text-xl">{price.toFixed(2).slice(-2)}</span>
            </span>
            {discount !== null && previousPrice !== null && (
              <span className="ml-auto grid justify-items-end text-lg font-bold">
                <span>
                  {new Intl.NumberFormat(locale, { style: "percent" }).format(-discount / 100)}
                </span>
                <s className="font-medium">
                  <span className="sr-only">{t("was", { price: money(previousPrice) })}</span>
                  <span aria-hidden>{money(previousPrice)}</span>
                </s>
              </span>
            )}
          </p>
          {unit && (
            <p className="text-base font-medium">
              {t(unit.per === "kg" ? "perKg" : "perL", { price: money(Math.round(unit.value * 100) / 100) })}
            </p>
          )}
        </>
      )}
    </div>
  );
}
