"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useWakeLock } from "@/components/use-wake-lock";
import type { CodeType } from "@/lib/schemas";

type Library = Pick<typeof import("bwip-js/browser"), "toSVG">;
const lazy = () => import("bwip-js/browser").then((m): Library => m.default);

/** Vykreslí kód z uloženého typu a hodnoty. Knihovna se stáhne až při otevření karty. */
export function CardCode({ codeType, codeValue, store, load = lazy, awake = true }: {
  codeType: CodeType; codeValue: string; store: string;
  /** Offline stránka má knihovnu přibalenou, bez internetu ji není odkud stáhnout. */
  load?: () => Promise<Library>;
  /** Nechat displej svítit, dokud je kód vidět. */
  awake?: boolean;
}) {
  const t = useTranslations("wallet");
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    load()
      .then((bwip) => {
        const svg = bwip.toSVG({ bcid: codeType, text: codeValue, scale: 3, ...(["qrcode", "azteccode"].includes(codeType) ? {} : { height: 22 }) });
        if (active) setSrc(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [codeType, codeValue, load]);

  // Displej u pokladny nezhasne.
  useWakeLock(awake);

  return (
    <div className="grid justify-items-center gap-3 rounded-lg bg-white px-4 py-6 text-[#14204a]">
      <div className="flex h-44 w-full items-center justify-center">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- SVG vzniká v prohlížeči, optimalizace nemá co dělat
          <img src={src} alt={t("codeAlt", { store })} className="h-full min-h-0 w-full object-contain" />
        ) : (
          <p role="status">{t(failed ? "codeError" : "loading")}</p>
        )}
      </div>
      <p className="max-h-24 max-w-full overflow-y-auto text-xl font-semibold break-all tabular-nums">{codeValue}</p>
    </div>
  );
}
