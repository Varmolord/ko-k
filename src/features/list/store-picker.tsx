"use client";

import { ChevronRight, ScanBarcode, Search, Store } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usePurchases } from "@/components/use-prices";
import { useUserData } from "@/components/user-data";
import { newestFirst } from "@/lib/basket";
import { sameStore, type WalletCard } from "@/lib/deals";
import { cardsForStore, chains, searchStores, storeOfCard } from "@/lib/stores";

const SHOWN = 7;

/** Kam jdu nakupovat. Nahoře jsou obchody ze seznamu, poslední nákupy a obchody s kartou. */
export function StorePicker({ stores, onPick, onClose }: { stores: string[]; onPick: (store: string | null) => void; onClose: () => void }) {
  const t = useTranslations("goTo");
  const close = useTranslations("comfort")("close");
  const { wallet, data: { profile } } = useUserData();
  const purchases = usePurchases();
  const [query, setQuery] = useState("");
  const cards = wallet.filter((i): i is WalletCard => i.kind === "card");
  const recent = newestFirst(purchases).flatMap((p) => p.store ?? []).slice(0, 5);
  const all = [...stores, ...recent, ...cards.map((c) => storeOfCard(c.name)), ...profile.stores, ...chains]
    .reduce<string[]>((known, s) => (known.some((k) => sameStore(k, s)) ? known : [...known, s]), []);
  const typed = query.trim().slice(0, 60);
  const shown = typed ? searchStores(all, typed) : all;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (typed) onPick(all.find((s) => sameStore(s, typed)) ?? shown[0] ?? typed);
  };
  const row = "flex min-h-15 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-accent";
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={close} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold">{t("title")}</DialogTitle>
          <DialogDescription className="text-base">{t("hint")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={60} autoComplete="off" enterKeyHint="go" aria-label={t("search")} placeholder={t("search")} className="pl-12" />
        </form>
        <ul className="-mx-2">
          {shown.slice(0, SHOWN).map((s) => {
            const has = cardsForStore(cards, s).length > 0;
            return (
              <li key={s}>
                <button type="button" className={row} onClick={() => onPick(s)}>
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary text-primary"><Store className="size-5.5" aria-hidden /></span>
                  <span className="min-w-0 flex-1"><strong className="block leading-snug break-words">{s}</strong>{has && <span className="flex items-center gap-1.5 text-[0.9375rem] text-muted-foreground"><ScanBarcode className="size-4 shrink-0" aria-hidden />{t("hasCard")}</span>}</span>
                  <ChevronRight className="size-5.5 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />
                </button>
              </li>
            );
          })}
          {typed && !all.some((s) => sameStore(s, typed)) && (
            <li><button type="button" className={row} onClick={() => onPick(typed)}><strong className="min-w-0 break-words">{t("other", { name: typed })}</strong></button></li>
          )}
        </ul>
        <Button variant="outline" className="h-13" onClick={() => onPick(null)}>{t("anywhere")}</Button>
      </DialogContent>
    </Dialog>
  );
}
