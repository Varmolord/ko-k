"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Tile } from "@/components/art";
import { notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useListSteps } from "@/components/use-list-steps";
import { useUserData } from "@/components/user-data";
import { healthConflicts, isDisliked, runningOut, type HistoryEntry } from "@/lib/frequent";
import { purchaseHistory } from "@/lib/purchase-history";
import { restock } from "@/lib/restock";

/** Jednou denně se zeptá na věci, které člověk kupuje pravidelně a podle zvyku mu docházejí. */
export function RestockDialog() {
  const user = useUserData();
  const { today, lists: { items }, data: { profile, health } } = user;
  const history = useSyncExternalStore(purchaseHistory.subscribe, purchaseHistory.get, purchaseHistory.getServer);
  const [offer, setOffer] = useState<HistoryEntry[] | null>(null);
  const due = useMemo(() => runningOut(history, items, today).filter(({ name }) => {
    const { allergens, diets } = healthConflicts(name, health);
    return allergens.length + diets.length === 0 && !isDisliked(name, profile.dislikes);
  }), [history, items, today, health, profile.dislikes]);

  useEffect(() => {
    const { off, day } = restock.get();
    if (off || day === today || due.length === 0) return;
    // Stránka se nejdřív ukáže, ať okno nevyskočí do prázdna.
    const timer = setTimeout(() => {
      restock.asked(today);
      setOffer(due);
    }, 700);
    return () => clearTimeout(timer);
  }, [due, today]);
  return offer && <Offer items={offer} onClose={() => setOffer(null)} />;
}

function Offer({ items, onClose }: { items: HistoryEntry[]; onClose: () => void }) {
  const t = useTranslations("restock");
  const user = useUserData();
  const steps = useListSteps(user);
  const [off, setOff] = useState<string[]>([]);
  const chosen = items.filter((i) => !off.includes(i.name));
  const later = (names: string[]) => names.length && purchaseHistory.snooze(names, user.today);
  const close = () => {
    later(items.map((i) => i.name));
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent closeLabel={t("later")} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold">{t("title")}</DialogTitle>
          <DialogDescription className="text-base">{t("text")}</DialogDescription>
        </DialogHeader>
        <ul className="-mx-2">
          {items.map(({ name, category, gap }) => (
            <li key={name}>
              <label className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5">
                <Tile name={name} category={category} />
                <span className="min-w-0 flex-1"><strong className="block leading-snug break-words">{name}</strong><span className="text-[0.9375rem] text-muted-foreground">{t("every", { count: Math.max(1, Math.round(gap ?? 1)) })}</span></span>
                <input type="checkbox" className="tick tick-square" checked={!off.includes(name)} onChange={(e) => setOff(e.target.checked ? off.filter((n) => n !== name) : [...off, name])} />
              </label>
            </li>
          ))}
        </ul>
        <Button
          className="h-14 text-lg font-bold" disabled={chosen.length === 0}
          onClick={() => {
            later(off);
            steps.add(chosen.map(({ name, category }) => ({ name, category, quantity: 1, store: null })));
            onClose();
          }}
        >
          {t("add", { count: chosen.length })}
        </Button>
        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="ghost" onClick={close}>{t("later")}</Button>
          <Button variant="ghost" className="text-muted-foreground" onClick={() => { restock.turn(false); onClose(); notice.show(t("off")); }}>{t("never")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
