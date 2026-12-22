"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { LoyaltyCard } from "@/lib/schemas";

/** Vykreslí kód z uloženého typu a hodnoty. Knihovna se stáhne až při otevření karty. */
export function CardCode({ card, store }: { card: LoyaltyCard; store: string }) {
  const t = useTranslations("wallet");
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    import("bwip-js/browser")
      .then(({ default: bwip }) => {
        const svg = bwip.toSVG({ bcid: card.codeType, text: card.codeValue, scale: 3, height: 22 });
        if (active) setSrc(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [card]);

  return (
    <div className="grid justify-items-center gap-4 rounded-md bg-white px-4 py-8 text-[#10272e]">
      <div className="flex h-48 w-full items-center justify-center">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- SVG vzniká v prohlížeči, optimalizace nemá co dělat
          <img src={src} alt={t("codeAlt", { store, value: card.codeValue })} className="h-full min-h-0 w-full object-contain" />
        ) : (
          <p role="status">{t(failed ? "codeError" : "loading")}</p>
        )}
      </div>
      <p className="text-xl font-semibold break-all tabular-nums">{card.codeValue}</p>
    </div>
  );
}
