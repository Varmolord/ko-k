"use client";

import { ListChecks, Scale, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { ProductShelf } from "@/features/products/product-shelf";

const stops = [["list", ListChecks], ["compare", Scale], ["wallet", Wallet]] as const;

/** Poslední krok průvodce: nastavení rovnou na skutečných výrobcích a co kde najde. */
export function Tour() {
  const t = useTranslations("guide.tour");
  return (
    <div className="grid gap-8">
      <ProductShelf />
      <ul className="grid gap-3 lg:grid-cols-3">
        {stops.map(([key, Icon]) => (
          <li key={key} className="flex gap-4 rounded-lg bg-card p-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-secondary text-primary"><Icon className="size-6" aria-hidden /></span>
            <span className="min-w-0"><strong className="block text-lg">{t(`${key}.title`)}</strong><span className="text-muted-foreground">{t(`${key}.text`)}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
