"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { CodeType } from "@/lib/schemas";

type Library = Pick<typeof import("bwip-js/browser"), "toSVG">;
const lazy = () => import("bwip-js/browser").then((m): Library => m.default);

/** Vykreslí kód z uloženého typu a hodnoty. Knihovna se stáhne až při otevření karty. */
export function CardCode({ codeType, codeValue, store, load = lazy }: {
  codeType: CodeType; codeValue: string; store: string;
  /** Offline stránka má knihovnu přibalenou, bez internetu ji není odkud stáhnout. */
  load?: () => Promise<Library>;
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

  // Displej u pokladny nezhasne. Zámek se po návratu do aplikace musí vzít znovu.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let active = true;
    const keepAwake = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      const next = await navigator.wakeLock.request("screen").catch(() => null);
      if (active) lock = next;
      else void next?.release();
    };
    void keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release();
    };
  }, []);

  return (
    <div className="grid justify-items-center gap-4 rounded-md bg-white px-4 py-8 text-[#10272e]">
      <div className="flex h-52 w-full items-center justify-center">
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
