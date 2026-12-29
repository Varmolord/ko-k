"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { voteCoupon } from "@/app/penezenka/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useUserData } from "@/components/user-data";
import { newId } from "@/lib/item-actions";
import type { PublicCoupons, Vote } from "@/lib/coupon-providers";
import { sortByReliability } from "@/lib/coupons";
import { sameStore } from "@/lib/deals";
import { categorySchema, type PublicCoupon } from "@/lib/schemas";
import { normalizeText } from "@/lib/text";
import { CopyCode, CouponRow, useCouponFacts } from "./coupon-row";

const PAGE = 20;

export function FindCoupons({ data }: { data: PublicCoupons }) {
  const t = useTranslations();
  const { account, accountsEnabled, wallet, walletStatus, saveWalletItem } = useUserData();
  const { facts, date } = useCouponFacts();
  const [store, setStore] = useState("");
  const [category, setCategory] = useState("all");
  const [votes, setVotes] = useState(data.votes);
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  /** Součty ze serveru už obsahují hlas platný při načtení, změnu dopočítáme. */
  const counted = (c: PublicCoupon): PublicCoupon => {
    const shift = (kind: Vote) => c[kind] + Number(votes[c.id] === kind) - Number(data.votes[c.id] === kind);
    return { ...c, worked: shift("worked"), failed: shift("failed") };
  };
  const vote = async (id: string, value: Vote) => {
    const before = votes[id];
    const next = before === value ? undefined : value;
    const apply = (v: Vote | undefined) => setVotes((all) => {
      const { [id]: _old, ...rest } = all;
      void _old;
      return v ? { ...rest, [id]: v } : rest;
    });
    apply(next);
    setFailed(false);
    const { ok } = await voteCoupon(id, next ?? null).catch(() => ({ ok: false }));
    if (!ok) {
      apply(before);
      setFailed(true);
    }
  };
  // Pořadí drží podle stavu při načtení, aby kupón po hlasu neuskočil.
  const rows = sortByReliability(data.coupons).filter(
    (c) => normalizeText(c.store).includes(normalizeText(store)) && (category === "all" || c.category === category),
  );
  const hasSample = data.coupons.some((c) => c.source.sample);

  return (
    <div className="grid gap-6">
      {hasSample && <p className="max-w-prose rounded-md border-2 border-dashed border-foreground px-4 py-3 font-semibold">{t("wallet.sample")}</p>}
      {data.failed && <p role="status" className="font-semibold">{t("wallet.sourceDown")}</p>}
      <div className="grid gap-4 sm:max-w-xl sm:grid-cols-2">
        <label className="grid gap-1 font-semibold">
          {t("wallet.store")}
          <Input value={store} onChange={(e) => setStore(e.target.value)} type="search" maxLength={60} placeholder={t("wallet.storePlaceholder")} className="font-normal" />
        </label>
        <label className="grid gap-1 font-semibold">
          {t("wallet.category")}
          <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)} className="font-normal">
            <option value="all">{t("wallet.all")}</option>
            {categorySchema.options.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
          </NativeSelect>
        </label>
      </div>
      <p className="max-w-prose text-muted-foreground">
        {t("wallet.order")}{" "}
        {!data.canVote && accountsEnabled && !account && <Link href="/ucet/prihlaseni" className="font-semibold text-primary underline underline-offset-4">{t("wallet.voteSignIn")}</Link>}
      </p>
      {failed && <p role="alert" className="font-semibold text-destructive">{t("wallet.voteFailed")}</p>}
      {rows.length === 0 && <p role="status" className="py-6">{t("wallet.noCoupons")}</p>}
      <ul className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        {rows.slice(0, limit).map((original) => {
          const c = counted(original);
          const total = c.worked + c.failed;
          const mine = wallet.some((i) => i.kind === "coupon" && i.code === c.code && sameStore(i.store, c.store));
          return (
            <CouponRow
              key={c.id} coupon={c}
              facts={[...facts(c), [t("wallet.source"), c.source.name], [t("wallet.verified"), date(c.verifiedAt)]]}
            >
              <div className="flex flex-wrap items-center gap-3">
                <CopyCode code={c.code} />
                {c.url && <Button asChild><a href={c.url} target="_blank" rel={`noreferrer nofollow${c.affiliate ? " sponsored" : ""}`}>{t("wallet.goToStore")}</a></Button>}
                {/* Smyšlený kupón do skutečné peněženky nepatří, počítal by se do cen. */}
                {!c.source.sample && walletStatus === "ok" && (
                  <Button
                    variant="outline" disabled={mine}
                    onClick={() => saveWalletItem({
                      kind: "coupon", id: newId(), store: c.store, discount: c.discount, code: c.code, codeType: null, validUntil: c.validUntil,
                      minPurchase: c.minPurchase, conditions: c.conditions, category: c.category, url: c.url, used: false,
                    })}
                  >
                    {t(mine ? "wallet.inMine" : "wallet.toMine")}
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {data.canVote && ([["worked", ThumbsUp], ["failed", ThumbsDown]] as const).map(([value, Icon]) => (
                  <Button
                    key={value} size="sm" variant="outline" aria-pressed={votes[c.id] === value} onClick={() => vote(c.id, value)}
                    className="h-11 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  >
                    <Icon aria-hidden />{t(`wallet.${value}`)}
                  </Button>
                ))}
                <span role="status">{total ? t("wallet.votes", { worked: c.worked, total }) : t("wallet.noVotes")}</span>
              </div>
              {c.affiliate && <p className="text-muted-foreground">{t("wallet.affiliate")}</p>}
            </CouponRow>
          );
        })}
      </ul>
      {rows.length > limit && <Button variant="outline" className="justify-self-start" onClick={() => setLimit(limit + PAGE)}>{t("wallet.more")}</Button>}
    </div>
  );
}
