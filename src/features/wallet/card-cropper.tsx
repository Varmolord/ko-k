"use client";

import { Minus, Plus, RotateCw, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { CARD_RATIO, centered, drawCard, encodeCard, LIMITS, place, type Placement } from "@/lib/card-image";

const WIDTH = 856;
const STEP = 0.03;
/** O kolik dílků posune ťuknutí na − a +, zhruba 5 %. */
const NUDGE = 5;
/** Posuvníky jdou po celých dílcích. Přiblížení logaritmicky, ať má zmenšování stejně jemný krok jako zvětšování. */
const percent = { to: (value: number) => Math.round(value * 100), from: (notch: number) => notch / 100 };
const scales = { zoom: { to: (value: number) => Math.round(Math.log(value) * 100), from: (notch: number) => Math.exp(notch / 100) }, wide: percent, tall: percent };

/** Zarovnání fotky do tvaru karty: posunout prstem nebo šipkami, přiblížit a otočit. Fotka neopouští zařízení. */
export function CardCropper({ file, background, onDone, onCancel }: { file: Blob; background: string; onDone: (canvas: HTMLCanvasElement, image: string) => void; onCancel: () => void }) {
  const t = useTranslations("wallet.look");
  const id = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [failed, setFailed] = useState(false);
  const [placement, setPlacement] = useState<Placement>(centered);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let bitmap: ImageBitmap | null = null;
    let active = true;
    createImageBitmap(file, { imageOrientation: "from-image" }).then((loaded) => {
      bitmap = loaded;
      if (active) setImage(loaded);
      else loaded.close();
    }, () => active && setFailed(true));
    return () => {
      active = false;
      bitmap?.close();
    };
  }, [file]);
  useEffect(() => {
    if (canvas.current && image) drawCard(canvas.current, image, placement, WIDTH);
  }, [image, placement]);

  /** Posun držíme v mezích, ať se po dojetí na kraj hned hýbe zpátky. */
  const move = (dx: number, dy: number) => setPlacement((p) => {
    if (!image) return p;
    const next = place(image, { ...p, x: p.x + dx, y: p.y + dy }, WIDTH);
    return { ...p, x: next.x / WIDTH, y: (next.y * CARD_RATIO) / WIDTH };
  });
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
    if (!step) return;
    e.preventDefault();
    move(step[0]!, step[1]!);
  };
  if (failed) return <div className="grid justify-items-start gap-3"><p role="alert" className="font-semibold text-destructive">{t("failed")}</p><Button variant="outline" onClick={onCancel}>{t("cancel")}</Button></div>;
  return (
    <div className="grid gap-4">
      <canvas
        ref={canvas} width={WIDTH} height={Math.round(WIDTH / CARD_RATIO)} tabIndex={0} role="group" aria-label={t("frame")} onKeyDown={keys}
        style={{ width: `${placement.wide * 100}%`, background }}
        className="mx-auto cursor-grab touch-none rounded-xl outline-2 outline-foreground/40 active:cursor-grabbing"
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const box = e.currentTarget.getBoundingClientRect();
          // Posun počítáme v rozměrech karty, ořez může být menší.
          move(((e.clientX - drag.current.x) / box.width) * placement.wide, ((e.clientY - drag.current.y) / box.height) * placement.tall);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}
      />
      <div className="grid gap-1">
        {(["zoom", "wide", "tall"] as const).map((key) => {
          const { min, max } = LIMITS[key];
          const at = scales[key].to(placement[key]);
          const [low, high] = [scales[key].to(min), scales[key].to(max)];
          const set = (to: number) => setPlacement({ ...placement, [key]: scales[key].from(Math.min(high, Math.max(low, to))) });
          return (
            <div key={key}>
              <div className="flex justify-between gap-3">
                <label htmlFor={`${id}-${key}`} className="font-semibold">{t(key)}</label>
                <span aria-hidden className="text-muted-foreground tabular-nums">{Math.round(placement[key] * 100)} %</span>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" className="-ml-2 shrink-0" aria-label={t("less", { name: t(key) })} disabled={at <= low} onClick={() => set(at - NUDGE)}><Minus aria-hidden /></Button>
                <input
                  id={`${id}-${key}`} type="range" min={low} max={high} step={1} value={at} aria-valuetext={`${Math.round(placement[key] * 100)} %`}
                  onChange={(e) => set(Number(e.target.value))} className="h-11 w-full min-w-0 accent-primary"
                />
                <Button variant="ghost" size="icon" className="-mr-2 shrink-0" aria-label={t("more", { name: t(key) })} disabled={at >= high} onClick={() => set(at + NUDGE)}><Plus aria-hidden /></Button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setPlacement({ ...placement, rotation: (placement.rotation + 90) % 360, x: 0, y: 0 })}><RotateCw aria-hidden />{t("rotate")}</Button>
        <Button variant="outline" onClick={() => setPlacement(centered)}><Undo2 aria-hidden />{t("reset")}</Button>
      </div>
      <p className="text-muted-foreground">{t("hint")}</p>
      <div className="flex flex-wrap gap-3">
        <Button disabled={!image} onClick={() => canvas.current && onDone(canvas.current, encodeCard(canvas.current, background))}>{t("use")}</Button>
        <Button variant="ghost" onClick={onCancel}>{t("cancel")}</Button>
      </div>
    </div>
  );
}
