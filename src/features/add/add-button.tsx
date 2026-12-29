"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { NoticeBar } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AddPanel } from "./add-view";

export function AddButton({ store }: { store: string | null }) {
  const t = useTranslations("add");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" className="h-14 px-6 text-lg font-bold" onClick={() => setOpen(true)}><Plus strokeWidth={2.75} aria-hidden />{t("open")}</Button>
      <AddDialog store={store} open={open} onOpenChange={setOpen} />
    </>
  );
}

/** Přidání na otevřený seznam bez odchodu ze stránky. Okno zůstává otevřené, ať jde přidat víc věcí za sebou. */
export function AddDialog({ store, open, onOpenChange }: { store: string | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("add");
  return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent closeLabel={t("close")} aria-describedby={undefined} className="sm:max-w-xl" bodyClassName="gap-5" onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
          <DialogHeader className="pr-14 text-left"><DialogTitle className="text-2xl font-bold">{t("title")}</DialogTitle></DialogHeader>
          <AddPanel compact store={store} />
          <div className="sticky bottom-0 [&:not(:has(button))]:hidden"><NoticeBar inline /></div>
        </DialogContent>
      </Dialog>
  );
}
