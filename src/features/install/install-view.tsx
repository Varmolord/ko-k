"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { installPrompt } from "@/components/pwa-setup";
import { Button } from "@/components/ui/button";
import { Choice, ChoiceGroup } from "@/components/ui/choice";

const platforms = ["iphone", "android", "computer", "mac"] as const;
type Platform = (typeof platforms)[number];
const never = () => () => {};

function detect(): Platform {
  const ua = navigator.userAgent;
  // iPad se hlásí jako Mac, pozná se podle dotyku.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iphone";
  if (/Android/.test(ua)) return "android";
  return /Macintosh/.test(ua) && !/Chrome|Edg|Firefox/.test(ua) ? "mac" : "computer";
}
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);

export function InstallView() {
  const t = useTranslations("install");
  const detected = useSyncExternalStore(never, detect, () => null);
  const installed = useSyncExternalStore(never, isInstalled, () => false);
  const prompt = useSyncExternalStore(installPrompt.subscribe, installPrompt.get, () => null);
  const [chosen, setChosen] = useState<Platform | null>(null);
  const platform = chosen ?? detected;
  return (
    <div className="grid gap-8">
      <div className="grid gap-3">
        <h1>{t("title")}</h1>
        <p className="max-w-prose text-lg">{t("why")}</p>
      </div>
      {installed && <p role="status" className="max-w-prose rounded-md bg-secondary px-4 py-3 font-semibold">{t("installed")}</p>}
      {prompt && !installed && <Button className="h-13 justify-self-start text-lg" onClick={installPrompt.show}>{t("button")}</Button>}
      {platform && !installed && (
        <>
          <ChoiceGroup legend={t("device")}>
            {platforms.map((p) => <Choice key={p} type="radio" name="platform" checked={platform === p} onChange={() => setChosen(p)}>{t(`${p}.name`)}</Choice>)}
          </ChoiceGroup>
          <ol className="grid gap-3 lg:grid-cols-3">
            {([1, 2, 3] as const).map((n) => (
              <li key={n} className="flex gap-4 rounded-lg bg-card p-4">
                <span aria-hidden className="font-display text-4xl leading-none font-extrabold text-primary">{n}</span>
                <span className="text-lg">{t(`${platform}.step${n}`)}</span>
              </li>
            ))}
          </ol>
          <p className="max-w-prose text-muted-foreground">{t(`${platform}.note`)}</p>
        </>
      )}
    </div>
  );
}
