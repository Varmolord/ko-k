"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { readCode, type ScannedCode } from "@/lib/read-code";

type Problem = "denied" | "noCamera" | "scanFailed";

/** Živý sken kamerou. Snímky neopouštějí zařízení, kamera se vypne hned po přečtení. */
export function Scanner({ onCode }: { onCode: (code: ScannedCode) => void }) {
  const t = useTranslations("wallet.add");
  const video = useRef<HTMLVideoElement>(null);
  const report = useRef(onCode);
  const [problem, setProblem] = useState<Problem | null>(null);
  useEffect(() => {
    report.current = onCode;
  });

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true })!;

    const run = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setProblem("noCamera");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } });
      } catch (error) {
        if (active) setProblem((error as Error).name === "NotAllowedError" ? "denied" : "noCamera");
        return;
      }
      const element = video.current;
      if (!active || !element) return stream.getTracks().forEach((track) => track.stop());
      element.srcObject = stream;
      await element.play().catch(() => {});
      while (active) {
        if (element.readyState >= 2 && element.videoWidth) {
          const scale = Math.min(1, 1280 / element.videoWidth);
          canvas.width = Math.round(element.videoWidth * scale);
          canvas.height = Math.round(element.videoHeight * scale);
          context.drawImage(element, 0, 0, canvas.width, canvas.height);
          try {
            const code = await readCode(context.getImageData(0, 0, canvas.width, canvas.height));
            if (code && active) {
              active = false;
              stream.getTracks().forEach((track) => track.stop());
              return report.current(code);
            }
          } catch {
            if (active) setProblem("scanFailed");
            return;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    };
    void run();
    return () => {
      active = false;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  if (problem) return <p role="alert" className="font-semibold text-destructive">{t(problem)}</p>;
  return (
    <div className="grid gap-3">
      <div className="relative overflow-hidden rounded-md bg-black">
        <video ref={video} muted playsInline aria-label={t("camera")} className="aspect-[4/3] w-full object-cover" />
        <span aria-hidden className="absolute inset-x-6 top-1/2 h-0.5 bg-paper-sale" />
      </div>
      <p role="status">{t("aim")}</p>
    </div>
  );
}
