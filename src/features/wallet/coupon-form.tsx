"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useUserData } from "@/components/user-data";
import { newId } from "@/lib/item-actions";
import { isPaymentCard } from "@/lib/cards";
import type { CouponDraft, DraftField } from "@/lib/coupon-draft";
import type { WalletCoupon } from "@/lib/deals";
import { parseNumber } from "@/lib/product-page";
import { categorySchema, walletItemSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

const number = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

/** Kontrola slevy před uložením. Nejisté údaje jsou zvýrazněné, dokud je uživatel neopraví nebo neuloží. */
export function CouponForm({ draft, original, position: [index, total], onDone }: {
  draft: CouponDraft; original: WalletCoupon | null; position: [number, number]; onDone: (saved: boolean) => void;
}) {
  const t = useTranslations("wallet");
  const categories = useTranslations("categories");
  const { saveWalletItem, data: { profile }, wallet } = useUserData();
  const [unsure, setUnsure] = useState<DraftField[]>(draft.unsure);
  const [form, setForm] = useState({
    store: draft.store ?? "", type: draft.discount?.type ?? "percent",
    value: draft.discount ? (draft.discount.type === "other" ? draft.discount.text : number(draft.discount.value)) : "",
    code: draft.code ?? "", validUntil: draft.validUntil ?? "", minPurchase: number(draft.minPurchase), category: draft.category ?? "", conditions: draft.conditions ?? "",
  });
  const [problem, setProblem] = useState<"store" | "discount" | "minPurchase" | "payment" | "invalid" | "save" | null>(null);
  const [pending, setPending] = useState(false);
  const stores = useId();
  const known = [...new Set([...profile.stores, ...wallet.map((i) => (i.kind === "card" ? i.name : i.store))])];

  const set = (key: keyof typeof form, field: DraftField) => (e: { target: { value: string } }) => {
    setForm({ ...form, [key]: e.target.value });
    setUnsure(unsure.filter((f) => f !== field));
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.store.trim()) return setProblem("store");
    const amount = parseNumber(form.value);
    if (!form.value.trim() || (form.type !== "other" && !amount)) return setProblem("discount");
    const min = form.minPurchase.trim() ? parseNumber(form.minPurchase) : null;
    if (form.minPurchase.trim() && min === null) return setProblem("minPurchase");
    const code = form.code.trim() || null;
    if (code && isPaymentCard(code)) return setProblem("payment");
    const parsed = walletItemSchema.safeParse({
      kind: "coupon", id: original?.id ?? newId(), used: original?.used ?? false, store: form.store,
      discount: form.type === "other" ? { type: "other", text: form.value } : { type: form.type, value: amount },
      // Přepsaný kód už neodpovídá naskenovanému, vykreslit čárový kód by bylo nebezpečné.
      code, codeType: code && code === draft.code ? draft.codeType : null,
      validUntil: form.validUntil || null, minPurchase: min, conditions: form.conditions.trim() || null, category: form.category || null, url: draft.url,
    });
    if (!parsed.success) return setProblem("invalid");
    setPending(true);
    const ok = await saveWalletItem(parsed.data);
    setPending(false);
    if (ok) onDone(true);
    else setProblem("save");
  };

  const field = (name: DraftField, label: string, control: ReactNode, hint?: string) => {
    const check = unsure.includes(name);
    return (
      <label className={cn("grid content-start gap-1 font-semibold", check && "-mx-3 rounded-md border-2 border-dashed border-foreground bg-secondary px-3 py-2")}>
        {label}
        {control}
        {check ? <span>{t("coupon.verify")}</span> : hint && <span className="font-normal text-muted-foreground">{hint}</span>}
      </label>
    );
  };

  return (
    <>
      <DialogHeader className="pr-10 text-left">
        <DialogTitle className="font-label text-4xl font-bold">
          {original ? t("coupon.editTitle") : total > 1 ? t("coupon.reviewN", { index, total }) : t("coupon.review")}
        </DialogTitle>
        <DialogDescription className="text-base text-foreground">{t(unsure.length ? "coupon.reviewUnsure" : "coupon.reviewHint")}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} noValidate className="grid gap-5">
        {field("store", t("store"), <Input value={form.store} onChange={set("store", "store")} maxLength={60} list={stores} autoComplete="off" className="font-normal" />)}
        <datalist id={stores}>{known.map((s) => <option key={s} value={s} />)}</datalist>
        <div className="grid grid-cols-[1fr_9rem] items-start gap-3">
          {field("discount", t("coupon.discount"), <Input value={form.value} onChange={set("value", "discount")} maxLength={60} inputMode={form.type === "other" ? "text" : "decimal"} autoComplete="off" className="font-normal" />)}
          <label className="grid gap-1 font-semibold">
            {t("coupon.discountType")}
            <NativeSelect value={form.type} onChange={(e) => setForm({ ...form, type: (["percent", "amount", "other"] as const).find((x) => x === e.target.value) ?? "other" })} className="font-normal">
              {(["percent", "amount", "other"] as const).map((x) => <option key={x} value={x}>{t(`coupon.type.${x}`)}</option>)}
            </NativeSelect>
          </label>
        </div>
        {field("code", t("coupon.code"), <Input value={form.code} onChange={set("code", "code")} maxLength={500} autoComplete="off" className="font-normal" />)}
        <div className="grid items-start gap-5 sm:grid-cols-2">
          {field("validUntil", t("valid"), <Input type="date" value={form.validUntil} onChange={set("validUntil", "validUntil")} className="font-normal" />)}
          {field("minPurchase", t("coupon.min"), <Input value={form.minPurchase} onChange={set("minPurchase", "minPurchase")} inputMode="decimal" autoComplete="off" className="font-normal" />)}
        </div>
        {field("category", t("coupon.for"), (
          <NativeSelect value={form.category} onChange={set("category", "category")} className="font-normal">
            <option value="">{t("coupon.forAll")}</option>
            {categorySchema.options.map((c) => <option key={c} value={c}>{categories(c)}</option>)}
          </NativeSelect>
        ))}
        {field("conditions", t("coupon.conditions"), (
          <textarea
            value={form.conditions} onChange={set("conditions", "conditions")} maxLength={500} rows={2}
            className="rounded-md border border-input bg-card px-3 py-2 font-normal focus-visible:outline-3 focus-visible:outline-ring"
          />
        ), t("coupon.conditionsHint"))}
        <p role="alert" className="font-semibold text-destructive empty:hidden">{problem && t(`coupon.problem.${problem}`)}</p>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending}>{t("coupon.save")}</Button>
          {total > 1 && <Button type="button" variant="outline" onClick={() => onDone(false)}>{t("coupon.skip")}</Button>}
        </div>
      </form>
    </>
  );
}
