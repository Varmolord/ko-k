"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { PriceInput } from "@/components/price-input";
import { Button } from "@/components/ui/button";
import { CheckRow } from "@/components/ui/check-row";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ProductPhoto } from "@/features/products/product-photo";
import { useCatalog } from "@/features/products/use-catalog";
import { parsePrice } from "@/lib/basket";
import type { CatalogProduct } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { lineCategory, type EditedLine } from "./receipt-editor";

/** Oprava jedné věci z účtenky a výběr, který výrobek to je. */
export function LineDialog({ line, onSave, onClose }: { line: EditedLine; onSave: (line: EditedLine) => void; onClose: () => void }) {
  const t = useTranslations("receipt");
  const [name, setName] = useState(line.name);
  const [price, setPrice] = useState(line.price ? String(line.price).replace(".", ",") : "");
  const [quantity, setQuantity] = useState(String(line.quantity));
  const [discounted, setDiscounted] = useState(line.discounted);
  const [product, setProduct] = useState(line.product);
  const [query, setQuery] = useState("");
  const { products } = useCatalog({ q: query.trim() });

  const amount = parsePrice(price, 100_000);
  const count = /^\d{1,2}$/.test(quantity.trim()) && Number(quantity) >= 1 ? Number(quantity) : null;
  const ready = name.trim().length > 0 && typeof amount === "number" && amount > 0 && count !== null;
  const offered = [...(product && !line.options.some((o) => o.code === product.code) ? [product] : []), ...line.options, ...(query.trim().length > 1 ? products.slice(0, 6) : [])]
    .filter((p, i, all) => all.findIndex((x) => x.code === p.code) === i);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Okno je uvnitř formuláře účtenky, ten se odeslat nesmí.
    event.stopPropagation();
    if (ready) onSave({ ...line, name: name.trim(), price: amount, quantity: count, discounted, product });
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("close")} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold">{t(line.name ? "editTitle" : "addLine")}</DialogTitle>
          <DialogDescription className="text-base break-words">{line.text ? t("onReceipt", { text: line.text }) : t("editHint")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <label className="grid gap-1 font-semibold">{t("name")}<Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" className="font-normal" /></label>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <PriceInput label={t("linePrice")} value={price} max={100_000} onChange={setPrice} />
            <label className="grid content-start gap-1 font-semibold">{t("quantity")}<Input value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="numeric" maxLength={2} aria-invalid={count === null} className="font-normal" /></label>
          </div>
          <CheckRow checked={discounted} onChange={(e) => setDiscounted(e.target.checked)}>{t("discounted")}</CheckRow>
          {!line.weighed && (
            <fieldset className="grid min-w-0 gap-2">
              <legend className="mb-1 font-semibold">{t("product")}</legend>
              <p className="text-muted-foreground">{t("productHint")}</p>
              <ul className="grid gap-2">
                {offered.map((p) => <Option key={p.code} product={p} checked={product?.code === p.code} category={lineCategory({ ...line, product: p })} onPick={() => setProduct(p)} />)}
                <Option product={null} checked={product === null} onPick={() => setProduct(null)} />
              </ul>
              <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} aria-label={t("searchProduct")} placeholder={t("searchProduct")} autoComplete="off" />
            </fieldset>
          )}
          <Button type="submit" className="h-13 text-lg font-bold" disabled={!ready}>{t("saveLine")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Option({ product, checked, category = "other", onPick }: { product: CatalogProduct | null; checked: boolean; category?: ReturnType<typeof lineCategory>; onPick: () => void }) {
  const t = useTranslations("receipt");
  return (
    <li>
      <label className={cn("relative flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border-2 bg-card px-3 py-2 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ring", checked ? "border-primary" : "border-border")}>
        <input type="radio" name="vyrobek" checked={checked} onChange={onPick} className="size-5 shrink-0 accent-primary" />
        {product && <ProductPhoto src={product.image} name={product.name} category={category} className="size-11" />}
        <span className="min-w-0 leading-snug">{product ? <><strong className="block font-semibold break-words">{product.name}</strong><span className="text-sm text-muted-foreground">{[product.brand, product.quantity].filter(Boolean).join(", ")}</span></> : t("noProduct")}</span>
      </label>
    </li>
  );
}
