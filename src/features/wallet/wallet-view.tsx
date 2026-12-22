"use client";

import { Copy, ScanBarcode, ThumbsDown, ThumbsUp } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { useDiscountText } from "@/components/discount-value";
import { useSampleState } from "@/components/sample-state";
import { Button } from "@/components/ui/button";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMoney } from "@/components/use-money";
import { sampleCards } from "@/data/samples";
import { couponStatus, sortByReliability, type CouponStatus } from "@/lib/coupons";
import { categorySchema, storeSchema, type Coupon, type PublicCoupon } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { CardCode } from "./card-code";

export function WalletView() {
  const t = useTranslations("wallet");
  return (
    <div className="grid gap-8">
      <h1>{t("title")}</h1>
      <Tabs defaultValue="cards" className="gap-8">
        <TabsList className="w-full sm:w-fit">
          {(["cards", "mine", "find"] as const).map((v) => (
            <TabsTrigger key={v} value={v} className="px-2 sm:px-4">{t(v)}</TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="cards"><Cards /></TabsContent>
        <TabsContent value="mine"><MyDiscounts /></TabsContent>
        <TabsContent value="find"><FindCoupons /></TabsContent>
      </Tabs>
    </div>
  );
}

function Cards() {
  const t = useTranslations();
  return (
    <div className="grid gap-6">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sampleCards.map((card) => {
          const store = t(`samples.stores.${card.store}`);
          return (
            <li key={card.id}>
              <Dialog>
                <DialogTrigger
                  style={{ background: card.color }}
                  className="flex h-44 w-full flex-col justify-between rounded-lg p-5 text-left text-white"
                >
                  <span className="font-label text-4xl leading-none font-bold">{store}</span>
                  <span className="flex items-center gap-2 font-semibold">
                    <ScanBarcode className="size-6" aria-hidden />
                    {t("wallet.show")}
                  </span>
                </DialogTrigger>
                <DialogContent closeLabel={t("common.close")}>
                  <DialogHeader className="pr-10 text-left">
                    <DialogTitle className="font-label text-4xl font-bold">{store}</DialogTitle>
                    <DialogDescription className="text-base">{t("wallet.codeHint")}</DialogDescription>
                  </DialogHeader>
                  <CardCode card={card} store={store} />
                </DialogContent>
              </Dialog>
            </li>
          );
        })}
      </ul>
      <p className="max-w-prose text-muted-foreground">{t("wallet.addSoon")}</p>
    </div>
  );
}

/** Společná podoba slevy: částka na cenovce, podmínky vedle. */
function CouponRow({ coupon, muted, facts, children }: {
  coupon: Omit<Coupon, "used">;
  muted?: boolean;
  facts: [string, string][];
  children: React.ReactNode;
}) {
  const t = useTranslations();
  const discountText = useDiscountText();
  return (
    <li className="grid gap-x-6 gap-y-4 border-b py-6 sm:grid-cols-[8rem_1fr]">
      <p
        className={cn(
          "font-label justify-self-start self-start rounded-sm px-3 pt-2 pb-1 text-5xl leading-none font-extrabold",
          muted ? "bg-muted text-muted-foreground" : "bg-paper-sale text-paper-ink",
        )}
      >
        {discountText(coupon.discount)}
      </p>
      <div className="grid gap-4">
        <div>
          <h3 className="text-[1.75rem]">{t(`samples.stores.${coupon.store}`)}</h3>
          <p className="mt-1">{t(`samples.coupons.${coupon.id}`)}</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {children}
      </div>
    </li>
  );
}

function useCouponFacts() {
  const t = useTranslations();
  const format = useFormatter();
  const money = useMoney();
  const date = (iso: string | null) =>
    iso ? format.dateTime(new Date(`${iso}T12:00:00Z`), { dateStyle: "medium" }) : t("common.unknown");
  const facts = (c: Omit<Coupon, "used">): [string, string][] => [
    [t("wallet.valid"), date(c.validUntil)],
    [t("wallet.min"), c.minPurchase === null ? t("common.unknown") : money(c.minPurchase)],
  ];
  return { facts, date };
}

function CopyCode({ code }: { code: string | null }) {
  const t = useTranslations("wallet");
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  if (!code) return <p className="flex h-11 items-center text-muted-foreground">{t("noCode")}</p>;
  const copy = () =>
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(code))
      .then(() => setState("copied"), () => setState("failed"));
  return (
    <span className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={copy}>
        <Copy aria-hidden />
        {t("copy", { code })}
      </Button>
      <span role="status" className={state === "failed" ? "text-destructive" : "text-positive"}>
        {state === "copied" && t("copied")}
        {state === "failed" && t("copyFailed")}
      </span>
    </span>
  );
}

const statuses: CouponStatus[] = ["active", "expiring", "used", "expired"];

function MyDiscounts() {
  const t = useTranslations("wallet");
  const { coupons, today, setCouponUsed } = useSampleState();
  const { facts } = useCouponFacts();
  const [filter, setFilter] = useState<CouponStatus | "all">("all");
  const rows = coupons
    .map((coupon) => ({ coupon, status: couponStatus(coupon, today) }))
    .filter((r) => filter === "all" || r.status === filter);

  return (
    <div className="grid gap-4">
      <ChoiceGroup legend={t("filter")}>
        {(["all", ...statuses] as const).map((s) => (
          <Choice key={s} type="radio" name="status" checked={filter === s} onChange={() => setFilter(s)}>{t(s)}</Choice>
        ))}
      </ChoiceGroup>
      {rows.length === 0 && <p className="py-6">{t("none")}</p>}
      <ul>
        {rows.map(({ coupon, status }) => {
          const over = status === "used" || status === "expired";
          return (
            <CouponRow key={coupon.id} coupon={coupon} muted={over} facts={[[t("filter"), t(status)], ...facts(coupon)]}>
              <div className="flex flex-wrap items-center gap-3">
                {!over && <CopyCode code={coupon.code} />}
                {status !== "expired" && (
                  <Button variant="ghost" onClick={() => setCouponUsed(coupon.id, !coupon.used)}>
                    {t(coupon.used ? "markUnused" : "markUsed")}
                  </Button>
                )}
              </div>
            </CouponRow>
          );
        })}
      </ul>
      <p className="max-w-prose text-muted-foreground">{t("couponSoon")}</p>
    </div>
  );
}

/** Hlas uživatele se přičte k hlasům kupónu. */
function withVote(coupon: PublicCoupon, vote: "worked" | "failed" | undefined): PublicCoupon {
  return vote ? { ...coupon, [vote]: coupon[vote] + 1 } : coupon;
}

function FindCoupons() {
  const t = useTranslations();
  const { publicCoupons, votes, vote, today } = useSampleState();
  const { facts, date } = useCouponFacts();
  const [store, setStore] = useState("all");
  const [category, setCategory] = useState("all");

  // Pořadí drží podle původních hlasů, aby kupón po hlasování neuskočil pod prstem.
  const rows = sortByReliability(publicCoupons).filter(
    (c) =>
      (store === "all" || c.store === store) &&
      (category === "all" || c.category === category) &&
      couponStatus({ ...c, used: false }, today) !== "expired",
  );

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
        <label className="grid gap-1 font-semibold">
          {t("wallet.store")}
          <NativeSelect value={store} onChange={(e) => setStore(e.target.value)} className="font-normal">
            <option value="all">{t("wallet.all")}</option>
            {storeSchema.options.map((s) => <option key={s} value={s}>{t(`samples.stores.${s}`)}</option>)}
          </NativeSelect>
        </label>
        <label className="grid gap-1 font-semibold">
          {t("wallet.category")}
          <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)} className="font-normal">
            <option value="all">{t("wallet.all")}</option>
            {categorySchema.options.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
          </NativeSelect>
        </label>
      </div>
      <p className="text-muted-foreground">{t("wallet.order")}</p>
      {rows.length === 0 && <p className="py-6">{t("wallet.noCoupons")}</p>}
      <ul>
        {rows.map((original) => {
          const c = withVote(original, votes[original.id]);
          const total = c.worked + c.failed;
          return (
            <CouponRow
              key={c.id}
              coupon={c}
              facts={[
                ...facts(c),
                [t("wallet.source"), t("wallet.sourceValue")],
                [t("wallet.verified"), date(c.verifiedAt)],
              ]}
            >
              <CopyCode code={c.code} />
              <div className="flex flex-wrap items-center gap-2">
                {([["worked", ThumbsUp], ["failed", ThumbsDown]] as const).map(([value, Icon]) => (
                  <Button
                    key={value}
                    size="sm"
                    variant="outline"
                    className="h-11 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                    aria-pressed={votes[c.id] === value}
                    onClick={() => vote(c.id, value)}
                  >
                    <Icon aria-hidden />
                    {t(`wallet.${value}`)}
                  </Button>
                ))}
                <span role="status">
                  {total ? t("wallet.votes", { worked: c.worked, total }) : t("wallet.noVotes")}
                </span>
              </div>
              {c.affiliate && <p className="text-sm text-muted-foreground">{t("wallet.affiliate")}</p>}
            </CouponRow>
          );
        })}
      </ul>
    </div>
  );
}
