"use client";

import { BookOpen, CookingPot, History, Minus, Plus, Refrigerator, ReceiptText, ScanBarcode, Scale, Sparkles, Tag, TicketPercent, UserRound, Wallet, type LucideIcon } from "lucide-react";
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
  pantry: { href: "/spiz", icon: Refrigerator },
  profile: { href: "/profil", icon: UserRound },
};
/** Na počítači tolik sloupců, aby řady vyšly plné. Když to nejde, poslední tlačítko se roztáhne. */
const columns: Record<number, string> = {
  1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-2", 5: "lg:grid-cols-3 lg:*:last:col-span-2", 6: "lg:grid-cols-3",
  7: "lg:*:last:col-span-2", 9: "lg:grid-cols-3", 10: "lg:*:last:col-span-3 xl:grid-cols-5 xl:*:last:col-span-1", 11: "lg:*:last:col-span-2",
};
const box = "relative flex h-full min-h-22 w-full flex-col items-center justify-center gap-2 rounded-[20px] px-1 py-3 text-center text-sm leading-tight font-semibold";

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
    <section className="flex min-w-0 flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h2>{t("title")}</h2>
        <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)} className="min-h-11 rounded-full px-3 font-bold text-primary">
          {t(editing ? "done" : "edit")}
        </button>
      </div>
      {editing && <p className="text-muted-foreground">{t("hint")}</p>}
      {shown.length > 0 && (
        <ul className={cn("grid flex-1 auto-rows-fr grid-cols-4 gap-2.5", columns[shown.length])}>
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
