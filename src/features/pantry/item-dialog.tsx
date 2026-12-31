"use client";

import { Check, ListPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useListSteps } from "@/components/use-list-steps";
import { useUserData } from "@/components/user-data";
import type { PantryItem } from "@/lib/pantry";
import { pantryBook } from "@/lib/pantry-book";
import { fromDraft, PantryFields, toDraft } from "./fields";

export function ItemDialog({ item, onUsed, onClose }: { item: PantryItem; onUsed: () => void; onClose: () => void }) {
  const t = useTranslations("pantry");
  const steps = useListSteps(useUserData());
  const [draft, setDraft] = useState(() => toDraft(item));
  const next = fromDraft(draft);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("close")} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold break-words">{item.name}</DialogTitle>
          <DialogDescription className="text-base">{t("editHint")}</DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-5" onSubmit={(e) => { e.preventDefault(); if (next) { void pantryBook.save(next); onClose(); } }}>
          <PantryFields draft={draft} onChange={(changed) => setDraft((now) => ({ ...now, ...changed }))} />
          <Button type="submit" className="h-13 text-lg font-bold" disabled={!next}>{t("saveOne")}</Button>
          <div className="grid gap-3 sm:grid-cols-2">
            <Button type="button" variant="outline" className="h-12" onClick={() => { steps.add([{ name: item.name, category: item.category, quantity: 1, store: null }]); onClose(); }}><ListPlus aria-hidden />{t("toList")}</Button>
            <Button type="button" variant="outline" className="h-12" onClick={() => { onUsed(); onClose(); }}><Check aria-hidden />{t("used")}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
