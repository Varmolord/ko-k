"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { parseNumber } from "@/lib/product-page";
import { compareItemSchema, durabilityUnits, type CompareItem } from "@/lib/schemas";

const text = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

const MATERIAL = "Materiál";

/** Doplnění a oprava údajů. Co uživatel změní, se v tabulce označí jako zadané ručně. */
export function EditDialog({ item, isNew, note, onSave, onClose }: {
  item: CompareItem; isNew?: boolean; /** Upozornění místo běžné nápovědy. */ note?: string; onSave: (item: CompareItem) => void; onClose: () => void;
}) {
  const t = useTranslations("compare");
  const common = useTranslations("common");
  const [form, setForm] = useState({
    name: item.name, store: item.store ?? "", price: text(item.price), amount: text(item.amount?.value), unit: item.amount?.unit ?? "g",
    stars: item.quality === null ? "" : text(Math.round(item.quality / 2) / 10), nutriscore: item.nutriscore ?? "",
    durability: text(item.durability?.value), durabilityUnit: item.durability?.unit ?? "hours", warranty: text(item.warranty), material: item.extra.find((e) => e.name === MATERIAL)?.value ?? "",
  });
  const [error, setError] = useState(false);
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });

  const save = (event: FormEvent) => {
    event.preventDefault();
    const positive = (v: string) => (v.trim() ? parseNumber(v) || Number.NaN : null);
    const stars = form.stars.trim() ? (parseNumber(form.stars) ?? Number.NaN) : null;
    const amount = positive(form.amount);
    const durability = positive(form.durability);
    const starsChanged = form.stars !== (item.quality === null ? "" : text(Math.round(item.quality / 2) / 10));
    const next = {
      ...item,
      name: form.name, store: form.store.trim() || null, price: positive(form.price), amount: amount === null ? null : { value: amount, unit: form.unit },
      quality: starsChanged ? (stars === null ? null : stars * 20) : item.quality,
      nutriscore: form.nutriscore || null,
      durability: durability === null ? null : { value: durability, unit: form.durabilityUnit },
      warranty: positive(form.warranty),
      extra: [...(form.material.trim() ? [{ name: MATERIAL, value: form.material.trim().slice(0, 100) }] : []), ...item.extra.filter((e) => e.name !== MATERIAL)].slice(0, 40),
    };
    const parsed = compareItemSchema.safeParse(next);
    if (!parsed.success) return setError(true);
    const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
    const saved = parsed.data;
    onSave({
      ...item,
      ...saved,
      manual: [...new Set([
        ...item.manual,
        ...(["price", "amount", "quality", "durability", "warranty"] as const).filter((k) => changed(saved[k], item[k])),
        ...(saved.nutriscore !== item.nutriscore ? (["composition"] as const) : []),
      ])],
    });
  };
  const row = "grid content-start gap-1 font-semibold";

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={common("close")}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold">{t(isNew ? "edit.new" : "edit.title")}</DialogTitle>
          <DialogDescription className="text-base text-foreground">{note ?? t("edit.hint")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} noValidate className="grid gap-4">
          <label className={row}>{t("edit.name")}<Input {...field("name")} maxLength={120} className="font-normal" /></label>
          <label className={row}>{t("edit.store")}<Input {...field("store")} maxLength={60} className="font-normal" /><span className="font-normal text-muted-foreground">{t("edit.storeHint")}</span></label>
          {!item.facts && item.source !== "off" && <label className={row}>{t("material")}<Input {...field("material")} maxLength={100} placeholder={t("edit.materialExample")} className="font-normal" /></label>}
          <div className="grid grid-cols-2 gap-4">
            <label className={row}>{t("edit.price")}<Input {...field("price")} inputMode="decimal" className="font-normal" /></label>
            <label className={row}>{t("edit.stars")}<Input {...field("stars")} inputMode="decimal" className="font-normal" /></label>
            <label className={row}>{t("edit.amount")}<Input {...field("amount")} inputMode="decimal" className="font-normal" /></label>
            <label className={row}>
              {t("edit.unit")}
              <NativeSelect value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value === "ml" ? "ml" : "g" })} className="font-normal">
                <option value="g">g</option>
                <option value="ml">ml</option>
              </NativeSelect>
            </label>
            <label className={row}>{t("edit.durability")}<Input {...field("durability")} inputMode="decimal" className="font-normal" /></label>
            <label className={row}>
              {t("edit.durabilityUnit")}
              <NativeSelect
                value={form.durabilityUnit} className="font-normal"
                onChange={(e) => setForm({ ...form, durabilityUnit: (Object.keys(durabilityUnits) as (keyof typeof durabilityUnits)[]).find((u) => u === e.target.value) ?? "hours" })}
              >
                {(["hours", "days", "years"] as const).map((u) => <option key={u} value={u}>{t(`edit.${u}`)}</option>)}
              </NativeSelect>
            </label>
            <label className={row}>{t("edit.warranty")}<Input {...field("warranty")} inputMode="numeric" className="font-normal" /></label>
            <label className={row}>
              {t("edit.nutriscore")}
              <NativeSelect value={form.nutriscore} onChange={(e) => setForm({ ...form, nutriscore: e.target.value })} className="font-normal">
                <option value="">{common("unknown")}</option>
                {["a", "b", "c", "d", "e"].map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
              </NativeSelect>
            </label>
          </div>
          <div role="alert">{error && <p className="font-semibold text-destructive">{t("edit.error")}</p>}</div>
          <Button type="submit" className="justify-self-start">{t(isNew ? "edit.add" : "edit.save")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
