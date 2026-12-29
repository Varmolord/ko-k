"use client";

import { Search, Scale } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { foodDetails } from "@/app/porovnavac/actions";
import { ModeNav } from "@/components/mode-nav";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import type { CompareItem } from "@/lib/schemas";
import { AddProduct } from "./add-product";
import { Alternatives } from "./alternatives";
import { ItemCard } from "./item-card";
import { Results } from "./results";

const MAX = 5;

/** Porovnání žije jen v paměti stránky, přepnutí režimu ho nesmaže. */
export function CompareView({ mode, shared }: { mode: "compare" | "better"; shared: string | null }) {
  const t = useTranslations("compare");
  const { ready } = useUserData();
  const [items, setItems] = useState<CompareItem[]>([]);
  const options = (["compare", "better"] as const).map((key) => ({
    key, href: key === "compare" ? "/porovnavac" : "/porovnavac?rezim=lepsi", icon: key === "compare" ? Scale : Search,
    title: t(`mode.${key}`), hint: t(`mode.${key}Hint`),
  }));

  const add = (added: CompareItem[]) => {
    setItems((all) => [...all, ...added.filter((a) => !all.some((i) => i.key === a.key))].slice(0, MAX));
    // Úplné složení a živiny má až detail. Než dorazí, porovnává se s tím, co už víme.
    for (const { key } of added.filter((a) => a.source === "off")) {
      void foodDetails(key).catch(() => null).then((d) => d && setItems((all) => all.map((i) => (i.key === key ? { ...i, ...d, category: d.category ?? i.category, nutriscore: i.manual.includes("composition") ? i.nutriscore : d.nutriscore } : i))));
    }
  };
  const missing = mode === "compare" ? 2 - items.length : 1 - items.length;

  return (
    <div className="grid gap-8">
      <h1>{t("title")}</h1>
      <ModeNav label={t("mode.label")} current={mode} options={options} />
      {items.length < MAX ? (
        <AddProduct
          key={mode}
          label={t(mode === "compare" ? "add.label" : items.length ? "add.labelMore" : "add.labelOne")}
          taken={items.map((i) => i.key)} shared={shared} onAdd={add}
        />
      ) : (
        <p className="font-semibold">{t("full", { max: MAX })}</p>
      )}
      {/* Bez načtených alergií nejde upozornit na nebezpečné složení. */}
      {ready && (
        <>
          {items.length > 0 && (
            <section className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <h2>{t("items", { count: items.length })}</h2>
                <Button variant="ghost" onClick={() => setItems([])}>{t("clear")}</Button>
              </div>
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {items.map((item, i) => (
                  <ItemCard
                    key={item.key} item={item} note={mode === "better" && i === 0 && items.length > 1 ? t("baseNote") : undefined}
                    onChange={(next) => setItems((all) => all.map((x) => (x.key === item.key ? next : x)))}
                    onRemove={() => setItems((all) => all.filter((x) => x.key !== item.key))}
                  />
                ))}
              </ul>
              {missing > 0 && <p role="status" className="text-lg font-semibold">{t("needMore", { count: missing })}</p>}
            </section>
          )}
          {mode === "compare" && items.length >= 2 && <Results items={items} />}
          {mode === "better" && items[0] && <Alternatives key={items[0].key} base={items[0]} others={items.slice(1)} onAdd={(item) => add([item])} />}
        </>
      )}
    </div>
  );
}
