"use client";

import { CalendarPlus, Camera, ClipboardPaste, Keyboard, Plus, ScanBarcode } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { readCoupon, type ReadResult } from "@/app/penezenka/actions";
import { useDiscountText } from "@/components/discount-value";
import { Empty } from "@/components/empty";
import { Button } from "@/components/ui/button";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useUserData } from "@/components/user-data";
import { emptyDraft, type CouponDraft } from "@/lib/coupon-draft";
import { couponStatus, type CouponStatus } from "@/lib/coupons";
import type { WalletCoupon } from "@/lib/deals";
import { reminderIcs } from "@/lib/ics";
import { readCode } from "@/lib/read-code";
import { shrinkImage } from "@/lib/shrink-image";
import { cn } from "@/lib/utils";
import { CardCode } from "./card-code";
import { CouponForm } from "./coupon-form";
import { CopyCode, CouponRow, useCouponFacts } from "./coupon-row";
import { ChoiceBody, choiceClass, FileButton } from "./file-button";
import { RemoveButton } from "./remove-button";

const statuses: CouponStatus[] = ["active", "expiring", "used", "expired"];
const order: Record<CouponStatus, number> = { expiring: 0, active: 1, used: 2, expired: 3 };
type Editing = { drafts: CouponDraft[]; index: number; saved: WalletCoupon | null };

export function MyDiscounts() {
  const t = useTranslations("wallet");
  const { wallet, today, data: { profile }, saveProfile, saveWalletItem, removeWalletItem } = useUserData();
  const { facts } = useCouponFacts();
  const [filter, setFilter] = useState<CouponStatus | "all">("all");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [shown, setShown] = useState<WalletCoupon | null>(null);
  const [saved, setSaved] = useState(0);
  const [failed, setFailed] = useState(false);
  const all = wallet.filter((i): i is WalletCoupon => i.kind === "coupon").map((coupon) => ({ coupon, status: couponStatus(coupon, today) }));
  const rows = all.filter((r) => filter === "all" || r.status === filter)
    .sort((a, b) => order[a.status] - order[b.status] || (a.coupon.validUntil ?? "9999").localeCompare(b.coupon.validUntil ?? "9999"));

  const next = (didSave: boolean) => {
    if (didSave) setSaved((n) => n + 1);
    setEditing((e) => (e && e.index + 1 < e.drafts.length ? { ...e, index: e.index + 1 } : null));
  };

  const addButton = <Button className={cn("h-13 text-lg", all.length > 0 && "justify-self-start")} onClick={() => { setSaved(0); setAdding(true); }}><Plus aria-hidden />{t("coupon.add")}</Button>;

  return (
    <div className="grid gap-6">
      <div role="status" className="empty:hidden">
        {saved > 0 && !editing && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-secondary px-5 py-3">
            <p className="font-semibold">{t("coupon.saved", { count: saved })}</p>
            {!profile.dealAlerts && <Button size="sm" variant="outline" className="h-11" onClick={() => saveProfile({ dealAlerts: true })}>{t("coupon.remind")}</Button>}
          </div>
        )}
      </div>
      {all.length === 0 ? <Empty title={t("coupon.emptyTitle")} text={t("coupon.empty")}>{addButton}</Empty> : addButton}
      {failed && <p role="alert" className="font-semibold text-destructive">{t("saveFailed")}</p>}

      {all.length > 0 && (
        <div>
          <ChoiceGroup legend={t("filter")}>
            {(["all", ...statuses] as const).map((s) => (
              <Choice key={s} type="radio" name="status" checked={filter === s} onChange={() => setFilter(s)}>{t(s)}</Choice>
            ))}
          </ChoiceGroup>
          {rows.length === 0 && <p className="py-6">{t("none")}</p>}
          <ul className="mt-4 grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {rows.map(({ coupon, status }) => {
              const over = status === "used" || status === "expired";
              return (
                <CouponRow key={coupon.id} coupon={coupon} muted={over} badge={t(status)} facts={facts(coupon)}>
                  <div className="flex flex-wrap items-center gap-2">
                    {!over && (coupon.code && coupon.codeType ? <Button size="sm" onClick={() => setShown(coupon)}><ScanBarcode aria-hidden />{t("show")}</Button> : <CopyCode code={coupon.code} />)}
                    {!over && coupon.url && <Button asChild size="sm" variant="outline"><a href={coupon.url} target="_blank" rel="noreferrer nofollow">{t("open")}</a></Button>}
                    {status !== "expired" && (
                      <Button size="sm" variant="outline" onClick={async () => setFailed(!(await saveWalletItem({ ...coupon, used: !coupon.used })))}>
                        {t(coupon.used ? "markUnused" : "markUsed")}
                      </Button>
                    )}
                    {!over && coupon.validUntil && <Reminder coupon={coupon} />}
                  </div>
                  <div className="-mx-2 -mb-2 flex flex-wrap border-t pt-2">
                    <Button variant="ghost" className="px-4" onClick={() => setEditing({ drafts: [{ ...coupon, unsure: [] }], index: 0, saved: coupon })}>{t("edit")}<span className="sr-only">: {coupon.store}</span></Button>
                    <RemoveButton name={coupon.store} onRemove={() => removeWalletItem(coupon.id)} />
                  </div>
                </CouponRow>
              );
            })}
          </ul>
        </div>
      )}

      {shown?.code && shown.codeType && (
        <Dialog open onOpenChange={(open) => !open && setShown(null)}>
          <DialogContent closeLabel={t("close")}>
            <DialogHeader className="pr-14 text-left">
              <DialogTitle className="text-2xl font-bold break-words">{shown.store}</DialogTitle>
              <DialogDescription className="text-base">{t("codeHint")}</DialogDescription>
            </DialogHeader>
            <CardCode codeType={shown.codeType} codeValue={shown.code} store={shown.store} />
          </DialogContent>
        </Dialog>
      )}
      {(adding || editing) && (
        <Dialog open onOpenChange={(open) => { if (!open) { setAdding(false); setEditing(null); } }}>
          <DialogContent closeLabel={t("close")}>
            {editing
              ? <CouponForm key={editing.index} draft={editing.drafts[editing.index]!} original={editing.saved} position={[editing.index + 1, editing.drafts.length]} onDone={next} />
              : <AddWay onDrafts={(drafts) => { setAdding(false); setEditing({ drafts, index: 0, saved: null }); }} />}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/** Připomínka jde přes kalendář telefonu: funguje i se zavřenou aplikací. */
function Reminder({ coupon }: { coupon: WalletCoupon }) {
  const t = useTranslations("wallet");
  const discountText = useDiscountText();
  const download = () => {
    const ics = reminderIcs(coupon.id, coupon.validUntil!, t("coupon.reminderTitle", { store: coupon.store, discount: discountText(coupon.discount) }));
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "sleva.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <Button size="sm" variant="outline" onClick={download}><CalendarPlus aria-hidden />{t("coupon.calendar")}</Button>;
}

function AddWay({ onDrafts }: { onDrafts: (drafts: CouponDraft[]) => void }) {
  const t = useTranslations("wallet.coupon");
  const shared = useTranslations("wallet");
  const [mode, setMode] = useState<"choose" | "paste">("choose");
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "pending" | "photoFailed" | Extract<ReadResult, { ok: false }>["reason"]>("idle");

  const read = async (input: () => Promise<Parameters<typeof readCoupon>[0]>) => {
    setState("pending");
    let data;
    try {
      data = await input();
    } catch {
      return setState("photoFailed");
    }
    const result = await readCoupon(data).catch(() => ({ ok: false as const, reason: "failed" as const }));
    if (result.ok) onDrafts(result.drafts);
    else setState(result.reason);
  };
  const paste = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length > 1) void read(async () => ({ text }));
  };
  const pending = state === "pending";

  return (
    <>
      <DialogHeader className="pr-14 text-left">
        <DialogTitle className="text-2xl font-bold">{t("add")}</DialogTitle>
        <DialogDescription className="text-base">{t("addHint")}</DialogDescription>
      </DialogHeader>
      {mode === "choose" ? (
        <div className="grid gap-3">
          <FileButton
            icon={<Camera />} title={t("photo")} hint={t("photoHint")} disabled={pending}
            onFile={(file) => read(async () => {
              const [image, barcode] = await Promise.all([shrinkImage(file), readCode(file).catch(() => null)]);
              return { image, barcode: barcode && barcode.value.length <= 500 ? barcode : null };
            })}
          />
          <button type="button" disabled={pending} className={`${choiceClass} cursor-pointer`} onClick={() => { setState("idle"); setMode("paste"); }}>
            <ChoiceBody icon={<ClipboardPaste />} title={t("paste")} hint={t("pasteHint")} />
          </button>
          <button type="button" disabled={pending} className={`${choiceClass} cursor-pointer`} onClick={() => onDrafts([emptyDraft])}>
            <ChoiceBody icon={<Keyboard />} title={shared("add.manual")} hint={t("manualHint")} />
          </button>
        </div>
      ) : (
        <form onSubmit={paste} className="grid gap-4">
          <label className="grid gap-1 font-semibold">
            {t("pasteLabel")}
            <textarea
              value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} rows={5}
              className="rounded-md border border-input bg-card px-3 py-2 font-normal focus-visible:outline-3 focus-visible:outline-ring"
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={pending}>{t("read")}</Button>
            <Button type="button" variant="ghost" onClick={() => setMode("choose")}>{shared("back")}</Button>
          </div>
        </form>
      )}
      <div role="status" className="grid justify-items-start gap-3 empty:hidden">
        {state !== "idle" && <p className="font-semibold">{t(`state.${state}`)}</p>}
        {state !== "idle" && !pending && <Button variant="outline" onClick={() => onDrafts([emptyDraft])}>{t("fillByHand")}</Button>}
      </div>
      <p className="text-muted-foreground">{t("aiNotice")} <Link href="/soukromi" className="underline underline-offset-4">{shared("aiPrivacy")}</Link></p>
    </>
  );
}
