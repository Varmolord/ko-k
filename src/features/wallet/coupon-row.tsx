"use client";

import { Copy } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { useDiscountText } from "@/components/discount-value";
import { Button } from "@/components/ui/button";
import { useMoney } from "@/components/use-money";
import type { Coupon } from "@/lib/schemas";
import { cn } from "@/lib/utils";

/** Společná podoba slevy: částka na cenovce, podmínky vedle. */
export function CouponRow({ coupon, muted, badge, facts, children }: {
  coupon: Coupon; muted?: boolean; badge?: string; facts: [string, string][]; children: ReactNode;
}) {
  const discountText = useDiscountText();
  return (
    <li className="grid gap-x-6 gap-y-4 border-b py-6 sm:grid-cols-[9rem_1fr]">
      <p
        className={cn(
          "font-label max-w-full justify-self-start self-start rounded-sm px-3 pt-2 pb-1 leading-none font-extrabold break-words",
          coupon.discount.type === "other" ? "text-3xl" : "text-5xl",
          muted ? "bg-muted text-muted-foreground" : "bg-paper-sale text-paper-ink",
        )}
      >
        {discountText(coupon.discount)}
      </p>
      <div className="grid min-w-0 gap-4">
        <div>
          {badge && <p className="font-semibold text-muted-foreground">{badge}</p>}
          <h3 className="text-[1.75rem] break-words">{coupon.store}</h3>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 font-semibold break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {children}
      </div>
    </li>
  );
}

export function useCouponFacts() {
  const t = useTranslations();
  const format = useFormatter();
  const money = useMoney();
  const date = (iso: string | null) =>
    iso ? format.dateTime(new Date(`${iso}T12:00:00Z`), { dateStyle: "medium" }) : t("common.unknown");
  const facts = (c: Coupon): [string, string][] => [
    [t("wallet.valid"), date(c.validUntil)],
    [t("wallet.min"), c.minPurchase === null ? t("common.unknown") : money(c.minPurchase)],
    ...(c.category ? [[t("wallet.category"), t(`categories.${c.category}`)] as [string, string]] : []),
    [t("wallet.terms"), c.conditions ?? t("common.unknown")],
  ];
  return { facts, date };
}

export function CopyCode({ code }: { code: string | null }) {
  const t = useTranslations("wallet");
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  if (!code) return <p className="flex h-11 items-center text-muted-foreground">{t("noCode")}</p>;
  const copy = () =>
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(code))
      .then(() => setState("copied"), () => setState("failed"));
  return (
    <span className="flex max-w-full flex-wrap items-center gap-3">
      <Button variant="outline" onClick={copy} className="h-auto min-h-11 max-w-full whitespace-normal">
        <Copy aria-hidden />
        <span className="min-w-0 break-all">{t("copy", { code: code.length > 40 ? `${code.slice(0, 40)}…` : code })}</span>
      </Button>
      <span role="status" className={state === "failed" ? "text-destructive" : "text-positive"}>
        {state === "copied" && t("copied")}
        {state === "failed" && t("copyFailed")}
      </span>
    </span>
  );
}
