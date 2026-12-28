"use client";

import { Pencil, ShieldAlert, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import type { CompareItem } from "@/lib/schemas";
import { EditDialog } from "./edit-dialog";
import { useConflicts, useItemFormat } from "./use-item-format";

export function ItemCard({ item, note, onChange, onRemove }: {
  item: CompareItem; note?: string; onChange: (item: CompareItem) => void; onRemove: () => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const cells = useItemFormat();
  const conflicts = useConflicts()(item);
  const { data: { health } } = useUserData();
  const [editing, setEditing] = useState(false);
  const watched = (health?.allergies.length ?? 0) + (health?.diets.length ?? 0) > 0;

  return (
    <li className="grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-2 border-b py-4">
      <div className="min-w-0">
        {note && <p className="text-sm font-semibold text-primary">{note}</p>}
        <h3 className="text-[1.75rem] break-words">{item.name}</h3>
        <p className="mt-1">{item.price === null && !item.foreignCurrency ? t("common.priceUnknown") : cells.price(item)}{item.amount && `, ${cells.amount(item)}`}</p>
        <p className="text-muted-foreground">
          {item.url ? (
            <a href={item.url} target="_blank" rel="noreferrer nofollow" className="underline underline-offset-4">{cells.source(item)}</a>
          ) : cells.source(item)}
          {(item.source === "url" || item.source === "off") && `, ${t("compare.loadedAt", { time: cells.loaded(item) })}`}
        </p>
        {item.inStock === false && <p className="mt-1 font-semibold text-destructive">{t("compare.soldOut")}</p>}
        {conflicts.length > 0 ? (
          <p className="mt-1 flex items-start gap-2 font-semibold text-destructive">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            {t("compare.conflict", { list: format.list(conflicts) })}
          </p>
        ) : (
          watched && item.source === "off" && item.allergens === null && <p className="mt-1 font-semibold text-destructive">{t("rec.unverified")}</p>
        )}
      </div>
      <Button variant="ghost" size="icon" aria-label={t("compare.remove", { name: item.name })} onClick={onRemove}><X aria-hidden /></Button>
      <Button variant="outline" size="sm" className="col-span-2 h-11 justify-self-start" onClick={() => setEditing(true)}>
        <Pencil aria-hidden />
        {t(item.price === null ? "compare.edit.fill" : "compare.edit.change")}
        <span className="sr-only">: {item.name}</span>
      </Button>
      {editing && <EditDialog item={item} onClose={() => setEditing(false)} onSave={(next) => { onChange(next); setEditing(false); }} />}
    </li>
  );
}
