"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type KeyboardEvent } from "react";
import { productDbs, type ProductDb } from "@/lib/product-db";
import { cn } from "@/lib/utils";

export type GalleryPhoto = { small: string; large: string; label: string };

const arrow = "absolute top-1/2 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-popover/90 text-foreground shadow disabled:invisible sm:grid";

/** Fotky vedle sebe: prstem se posouvají samy, myší šipkami a náhledy, na klávesnici šipkami. */
export function Gallery({ name, db, photos }: { name: string; db: ProductDb; photos: GalleryPhoto[] }) {
  const t = useTranslations("product.gallery");
  const track = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const [broken, setBroken] = useState<string[]>([]);
  const usable = photos.filter((p) => !broken.includes(p.large));
  const current = Math.min(shown, usable.length - 1);
  if (!usable.length) return null;

  const go = (index: number) => {
    const next = Math.max(0, Math.min(usable.length - 1, index));
    // Plynulost řídí CSS, aby platilo i nastavení omezeného pohybu.
    track.current?.scrollTo({ left: next * track.current.clientWidth });
  };
  const keys = (event: KeyboardEvent) => {
    const target = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: usable.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    go(target);
  };

  return (
    <div className="grid min-w-0 content-start gap-3">
      <div className="relative">
        <div
          ref={track} role="group" aria-label={t("label", { name })} tabIndex={0} onKeyDown={keys}
          onScroll={(e) => setShown(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
          className="flex snap-x snap-mandatory scroll-smooth overflow-x-auto overscroll-x-contain rounded-lg bg-white [scrollbar-width:none]"
        >
          {usable.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element -- cizí fotky nepřeukládáme
            <img
              key={p.large} src={p.large} alt={t("alt", { view: p.label, name })} loading="lazy" referrerPolicy="no-referrer" draggable={false}
              onError={() => setBroken((all) => [...all, p.large])}
              className="h-64 w-full shrink-0 snap-center object-contain p-3 sm:h-80 [@media(max-height:500px)]:h-44"
            />
          ))}
        </div>
        {usable.length > 1 && (
          <>
            <button type="button" className={cn(arrow, "left-2")} disabled={current === 0} aria-label={t("previous")} onClick={() => go(current - 1)}><ChevronLeft aria-hidden /></button>
            <button type="button" className={cn(arrow, "right-2")} disabled={current === usable.length - 1} aria-label={t("next")} onClick={() => go(current + 1)}><ChevronRight aria-hidden /></button>
          </>
        )}
      </div>
      <p aria-live="polite" className="text-center font-semibold">
        {usable[current]!.label}{usable.length > 1 && <span className="font-normal text-muted-foreground"> {t("position", { current: current + 1, count: usable.length })}</span>}
      </p>
      {usable.length > 1 && (
        <ul className="flex flex-wrap justify-center gap-2">
          {usable.map((p, i) => (
            <li key={p.large}>
              <button
                type="button" aria-label={t("show", { view: p.label })} aria-current={i === current || undefined} onClick={() => go(i)}
                className="grid size-14 place-items-center overflow-hidden rounded-sm border-3 border-transparent bg-white aria-[current=true]:border-primary"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- cizí fotky nepřeukládáme */}
                <img src={p.small} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-center text-sm text-muted-foreground">
        {t.rich("source", { name: productDbs[db].name, cc: (text) => <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.cs" target="_blank" rel="noreferrer" className="underline">{text}</a> })}
      </p>
    </div>
  );
}
