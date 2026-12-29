"use client";

import { BookOpen, CookingPot, History, Minus, Plus, ReceiptText, ScanBarcode, Scale, Sparkles, Tag, TicketPercent, UserRound, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { defaultShortcuts, shortcutSchema, shortcutStore, type Shortcut } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

const targets: Record<Shortcut, { href: string; icon: LucideIcon }> = {
  cards: { href: "/penezenka", icon: Wallet },
  compare: { href: "/porovnavac", icon: Scale },
  deals: { href: "/penezenka?cast=slevy", icon: Tag },
  cook: { href: "/nakoupit", icon: CookingPot },
  scan: { href: "/pridat?sken=1", icon: ScanBarcode },
  craving: { href: "/nakoupit?podle=chuti", icon: Sparkles },
  coupons: { href: "/penezenka?cast=kupony", icon: TicketPercent },
  history: { href: "/historie", icon: History },
  receipt: { href: "/uctenka", icon: ReceiptText },
  recipes: { href: "/recepty", icon: BookOpen },
  profile: { href: "/profil", icon: UserRound },
};
const box = "relative flex min-h-22 w-full flex-col items-center justify-center gap-2 rounded-[20px] px-1 py-3 text-center text-sm leading-tight font-semibold";

export function Shortcuts() {
  const t = useTranslations("home.buttons");
  const chosen = useSyncExternalStore(shortcutStore.subscribe, shortcutStore.get, () => defaultShortcuts);
  const [editing, setEditing] = useState(false);
  const body = (key: Shortcut) => {
    const Icon = targets[key].icon;
    return <><Icon className="size-6.5 text-primary" aria-hidden />{t(key)}</>;
  };
  // Při úpravách drží každé tlačítko své místo, ať neuskakuje pod prstem.
  const shown = editing ? shortcutSchema.options : chosen;

  return (
    <section className="grid gap-2">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h2>{t("title")}</h2>
        <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)} className="min-h-11 rounded-full px-3 font-bold text-primary">
          {t(editing ? "done" : "edit")}
        </button>
      </div>
      {editing && <p className="text-muted-foreground">{t("hint")}</p>}
      {shown.length > 0 && (
        <ul className="grid grid-cols-4 gap-2.5">
          {shown.map((key) => {
            const on = chosen.includes(key);
            return (
              <li key={key}>
                {editing ? (
                  <button
                    type="button" aria-pressed={on} onClick={() => shortcutStore.set(on ? chosen.filter((k) => k !== key) : [...chosen, key])}
                    className={cn(box, on ? "bg-card" : "outline-2 -outline-offset-2 outline-input outline-dashed")}
                  >
                    {body(key)}
                    <span aria-hidden className="absolute -top-1.5 -right-1 grid size-6 place-items-center rounded-full bg-foreground text-background">
                      {on ? <Minus className="size-4" strokeWidth={3} /> : <Plus className="size-4" strokeWidth={3} />}
                    </span>
                  </button>
                ) : (
                  <Link href={targets[key].href} className={cn(box, "bg-card hover:bg-accent")}>{body(key)}</Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
