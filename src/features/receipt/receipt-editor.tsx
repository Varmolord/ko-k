"use client";

import { AlertTriangle, ChevronRight, Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import type { ReadLine, ReadReceipt } from "@/app/uctenka/actions";
import { Tile } from "@/components/art";
import { PriceInput } from "@/components/price-input";
import { Button } from "@/components/ui/button";
import { CheckRow } from "@/components/ui/check-row";
import { Input } from "@/components/ui/input";
import { useMoney } from "@/components/use-money";
import { usePurchases } from "@/components/use-prices";
import { useUserData } from "@/components/user-data";
import { cleanStore, StoreField, useKnownStores } from "@/features/list/store-field";
import { productLabel } from "@/features/products/product-detail";
import { ProductPhoto } from "@/features/products/product-photo";
import { categoryFor } from "@/lib/art";
import { parsePrice } from "@/lib/basket";
import type { CatalogProduct } from "@/lib/catalog";
import { newId } from "@/lib/item-actions";
import { packSize, placeFor, type FoundFood } from "@/lib/pantry";
import { purchaseLog } from "@/lib/purchase-log";
import { boughtFromList, receiptGap, samePurchase, unitPrice } from "@/lib/receipt";
import type { Category, Purchase } from "@/lib/schemas";
import { LineDialog } from "./line-dialog";

export type EditedLine = Omit<ReadLine, "sure"> & { id: string; product: CatalogProduct | null };
export type SavedReceipt = {
  purchase: string; store: string | null; branch: string | null; date: string; count: number;
  /** Jídlo z účtenky, které jde rovnou dát do spíže. */
  food: FoundFood[];
  /** Věci s potvrzeným výrobkem, jejichž cenu jde sdílet. */
  shareable: { code: string; price: number; discounted: boolean }[];
};
export const lineName = (l: EditedLine) => (l.product ? productLabel(l.product) : l.name);
export const lineCategory = (l: EditedLine): Category => l.product?.department ?? categoryFor(l.name) ?? "other";

/** Datum na účtence není. Velikost balení známe z výrobku nebo z názvu, u váženého zboží ne. */
function toFood(l: EditedLine): FoundFood {
  const category = lineCategory(l);
  const size = l.weighed ? null : packSize(l.product?.quantity ?? null) ?? packSize(l.name);
  return { name: lineName(l).slice(0, 80), category, amount: l.weighed ? null : (size?.amount ?? 1) * l.quantity, unit: l.weighed ? "g" : size?.unit ?? "pcs", expires: null, dateKind: null, place: placeFor(category), image: l.product?.image ?? null };
}

/** Kontrola přečtené účtenky. Nic se neuloží, dokud to člověk nepotvrdí. */
export function ReceiptEditor({ receipt, onSaved, onCancel }: { receipt: ReadReceipt; onSaved: (saved: SavedReceipt) => void; onCancel: () => void }) {
  const t = useTranslations("receipt");
  const money = useMoney();
  const id = useId();
  const { today, data: { items }, removeItems } = useUserData();
  const purchases = usePurchases();
  const known = useKnownStores(receipt.store ? [receipt.store] : []);
  const [store, setStore] = useState(receipt.store ?? "");
  const [branch, setBranch] = useState(receipt.branch ?? "");
  const [date, setDate] = useState(receipt.date ?? today);
  const [paid, setPaid] = useState(receipt.total === null ? "" : String(receipt.total).replace(".", ","));
  const [lines, setLines] = useState<EditedLine[]>(() => receipt.lines.map(({ sure, ...l }) => ({ ...l, id: newId(), product: sure ? l.options[0] ?? null : null })));
  const [open, setOpen] = useState<string | null>(null);
  const [merge, setMerge] = useState(true);
  const [tick, setTick] = useState(true);

  const total = parsePrice(paid, 1_000_000);
  const where = cleanStore(store, known);
  const gap = receiptGap(lines, total ?? null);
  const badDate = !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today;
  // Kdo nákup ukončil v seznamu a pak vyfotil účtenku, by ho měl v historii dvakrát.
  const twin = samePurchase(purchases, date, where);
  const onList = boughtFromList(items, lines.flatMap((l) => [l.name, lineName(l)]));
  const edited = lines.find((l) => l.id === open);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (total === undefined || !lines.length || badDate) return;
    const old = twin && merge ? twin : null;
    const purchase: Purchase = {
      id: old?.id ?? newId(), date, list: old?.list ?? null, store: where, total,
      items: [
        ...lines.map((l) => ({ bought: true, name: lineName(l), category: lineCategory(l), quantity: l.quantity, uses: [], price: unitPrice(l) })),
        // Co v původním nákupu nikdo nezaškrtl, tam zůstane.
        ...(old?.items.filter((i) => !i.bought) ?? []),
      ].slice(0, 500),
    };
    void purchaseLog.save(purchase);
    if (tick && onList.length) removeItems(onList.map((i) => i.id));
    onSaved({
      purchase: purchase.id, store: where, branch: branch.trim() || null, date, count: lines.length, food: lines.filter((l) => lineCategory(l) !== "household").map(toFood),
      shareable: lines.flatMap((l) => (l.product && !l.weighed ? [{ code: l.product.code, price: unitPrice(l), discounted: l.discounted }] : [])),
    });
  };

  return (
    <form onSubmit={save} noValidate className="grid max-w-3xl gap-6">
      <p className="flex items-start gap-3 rounded-md bg-secondary px-4 py-3 font-semibold"><AlertTriangle className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />{t("checkHint")}</p>

      <section className="grid gap-3">
        <h2>{t("items", { count: lines.length })}</h2>
        <ul className="rounded-lg bg-card py-1">
          {lines.map((l) => (
            <li key={l.id} className="flex items-center gap-1 pr-1">
              <button type="button" onClick={() => setOpen(l.id)} className="flex min-h-17 min-w-0 flex-1 items-center gap-3 rounded-lg py-2 pl-3 text-left hover:bg-accent">
                {l.product ? <ProductPhoto src={l.product.image} name={l.product.name} category={lineCategory(l)} className="size-12" /> : <Tile name={l.name} category={lineCategory(l)} className="size-12 rounded-md" />}
                <span className="min-w-0 flex-1 leading-snug">
                  <strong className="block font-semibold break-words">{lineName(l)}</strong>
                  <span className="block text-sm break-words text-muted-foreground">{l.text}</span>
                  {!l.product && l.options.length > 0 && <span className="block text-sm font-semibold text-primary">{t("whichProduct")}</span>}
                </span>
                <span className="shrink-0 text-right tabular-nums"><strong className="font-display">{money(l.price)}</strong>{l.quantity > 1 && <span className="block text-sm text-muted-foreground">{t("pieces", { count: l.quantity })}</span>}</span>
                <ChevronRight className="size-5 shrink-0 text-primary" strokeWidth={2.5} aria-hidden /><span className="sr-only">, {t("edit")}</span>
              </button>
              <Button type="button" variant="ghost" size="icon" aria-label={t("remove", { name: lineName(l) })} onClick={() => setLines(lines.filter((x) => x.id !== l.id))}><X aria-hidden /></Button>
            </li>
          ))}
        </ul>
        <Button
          type="button" variant="outline" className="justify-self-start"
          onClick={() => { const line: EditedLine = { id: newId(), text: "", name: "", quantity: 1, weighed: false, price: 0, discounted: false, options: [], product: null }; setLines([...lines, line]); setOpen(line.id); }}
        ><Plus aria-hidden />{t("addLine")}</Button>
      </section>

      <div className="grid gap-5 rounded-lg bg-card p-5">
        <PriceInput label={t("paid")} value={paid} max={1_000_000} onChange={setPaid} />
        {gap !== 0 && <p role="status" className="font-semibold text-destructive">{t(gap > 0 ? "gapMissing" : "gapOver", { price: money(Math.abs(gap)) })}</p>}
        <StoreField known={known} value={store} none={t("noStore")} onChange={setStore} />
        <label className="grid gap-1 font-semibold">{t("branch")}<Input value={branch} onChange={(e) => setBranch(e.target.value)} maxLength={60} autoComplete="off" className="font-normal" /></label>
        <div className="grid gap-1">
          <label htmlFor={id} className="font-semibold">{t("date")}</label>
          <Input id={id} type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} aria-invalid={badDate} aria-describedby={`${id}-e`} className="max-w-56" />
          <p id={`${id}-e`} role="alert" className="font-semibold text-destructive empty:hidden">{badDate && t("badDate")}</p>
          {!receipt.date && !badDate && <p className="text-muted-foreground">{t("noDate")}</p>}
        </div>
      </div>

      {twin && <CheckRow checked={merge} note={t("mergeNote")} onChange={(e) => setMerge(e.target.checked)}>{t("merge")}</CheckRow>}
      {onList.length > 0 && <CheckRow checked={tick} note={onList.map((i) => i.name).join(", ")} onChange={(e) => setTick(e.target.checked)}>{t("tick", { count: onList.length })}</CheckRow>}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" className="h-14 text-lg font-bold" disabled={!lines.length || total === undefined || badDate}>{t("save")}</Button>
        <Button type="button" variant="ghost" className="h-14" onClick={onCancel}>{t("cancel")}</Button>
      </div>
      {edited && (
        <LineDialog
          key={edited.id} line={edited}
          onSave={(next) => { setLines(lines.map((l) => (l.id === next.id ? next : l))); setOpen(null); }}
          // Nová věc bez názvu po zavření nezůstane.
          onClose={() => { setLines(lines.filter((l) => l.id !== edited.id || l.name)); setOpen(null); }}
        />
      )}
    </form>
  );
}
