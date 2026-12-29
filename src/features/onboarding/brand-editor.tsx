"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MAX_BRANDS, type BrandChoice } from "@/lib/schemas";
import { normalizeText } from "@/lib/text";

/** Ke které věci chce člověk kterou značku: "hrášek" → "Bonduelle". Jedna věc má jednu značku. */
export function BrandEditor({ value, onChange }: { value: BrandChoice[]; onChange: (value: BrandChoice[]) => void }) {
  const t = useTranslations("guide.brands");
  const [item, setItem] = useState("");
  const [brand, setBrand] = useState("");
  const add = (event: FormEvent) => {
    event.preventDefault();
    const next = { item: item.trim(), brand: brand.trim() };
    if (!next.item || !next.brand) return;
    onChange([next, ...value.filter((b) => normalizeText(b.item) !== normalizeText(next.item))].slice(0, MAX_BRANDS));
    setItem("");
    setBrand("");
  };
  return (
    <div className="grid gap-6">
      <form onSubmit={add} className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
        <label className="grid gap-1 font-semibold">{t("item")}<Input value={item} onChange={(e) => setItem(e.target.value)} maxLength={40} placeholder={t("itemExample")} className="font-normal" /></label>
        <label className="grid gap-1 font-semibold">{t("brand")}<Input value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={40} placeholder={t("brandExample")} className="font-normal" /></label>
        <Button type="submit" variant="outline" className="h-12 justify-self-start">{t("add")}</Button>
      </form>
      {value.length > 0 && (
        <ul className="grid gap-2 lg:grid-cols-2">
          {value.map((b) => (
            <li key={b.item} className="flex items-center gap-3 rounded-lg bg-background py-2 pr-2 pl-3">
              <Tile name={b.item} className="size-11" />
              <span className="min-w-0 flex-1 break-words"><strong className="block">{b.item}</strong><span className="text-muted-foreground">{b.brand}</span></span>
              <Button type="button" variant="ghost" size="icon" aria-label={t("remove", { name: b.item })} onClick={() => onChange(value.filter((x) => x !== b))}><X aria-hidden /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
