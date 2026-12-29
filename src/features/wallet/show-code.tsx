"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { WalletCard } from "@/lib/deals";
import { cardsForStore } from "@/lib/stores";
import { cn } from "@/lib/utils";
import { CardCode } from "./card-code";
import { CardFace } from "./card-face";

type Load = Parameters<typeof CardCode>[0]["load"];

/** Karta k pokladně přímo z nákupu. Když sedí obchod, ukáže se rovnou, jinak si ji uživatel vybere. */
export function CardPicker({ cards, store, load, onClose }: { cards: WalletCard[]; store: string | null; load?: Load; onClose: () => void }) {
  const t = useTranslations("wallet");
  const [shown, setShown] = useState(() => (store ? cardsForStore(cards, store)[0] : cards.length === 1 ? cards[0] : undefined) ?? null);
  const missing = store !== null && cardsForStore(cards, store).length === 0;
  let body: ReactNode;
  if (shown) {
    body = (
      <>
        <CardCode codeType={shown.codeType} codeValue={shown.codeValue} store={shown.name} load={load} />
        {cards.length > 1 && <Button variant="outline" onClick={() => setShown(null)}>{t("otherCard")}</Button>}
      </>
    );
  } else if (cards.length === 0) {
    body = <Button asChild className="justify-self-start"><Link href="/penezenka">{t("card.add")}</Link></Button>;
  } else {
    body = (
      <>
        <CardTiles cards={cards} onPick={setShown} />
        {missing && <Button asChild variant="outline" className="justify-self-start"><Link href="/penezenka">{t("card.add")}</Link></Button>}
      </>
    );
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t("close")}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold break-words">{shown ? shown.name : t("pickCard")}</DialogTitle>
          <DialogDescription className="text-base">{shown ? t("codeHint") : !cards.length ? t("card.empty") : missing ? t("noCardFor", { store }) : t("pickHint")}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

/** Všechny karty stejně velké, v poměru stran skutečné karty. */
export function CardTiles({ cards, onPick, wide = false }: { cards: WalletCard[]; onPick: (card: WalletCard) => void; /** Na celou stránku, ne do okna. */ wide?: boolean }) {
  return (
    <ul className={cn("grid gap-3 sm:gap-4", wide ? "grid-cols-2 md:grid-cols-3 xl:grid-cols-4" : "grid-cols-2")}>
      {cards.map((c) => (
        <li key={c.id}><button type="button" onClick={() => onPick(c)} className="block w-full rounded-xl transition-transform active:scale-98"><CardFace card={c} /></button></li>
      ))}
    </ul>
  );
}
