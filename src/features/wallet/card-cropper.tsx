"use client";

import { Minus, Plus, RotateCw, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { CARD_RATIO, centered, drawCard, encodeCard, place, STRETCH, ZOOM, type Placement } from "@/lib/card-image";

const WIDTH = 856;
const STEP = 0.03;
/** O kolik dílků posune ťuknutí na − a +, zhruba 5 %. */
const NUDGE = 5;
/** Poloha posuvníku: celé číslo na logaritmické stupnici, 0 je původní velikost. */
const notch = (value: number) => Math.round(Math.log(value) * 100);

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
    if (canvas.current && image) drawCard(canvas.current, image, placement, background);
  }, [image, placement, background]);

  /** Posun držíme v mezích, ať se po dojetí na kraj hned hýbe zpátky. */
  const move = (dx: number, dy: number) => setPlacement((p) => {
    if (!image) return p;
    const height = WIDTH / CARD_RATIO;
    const next = place(image, { ...p, x: p.x + dx, y: p.y + dy }, WIDTH, height);
    return { ...p, x: next.x / WIDTH, y: next.y / height };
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
        className="w-full cursor-grab touch-none rounded-xl bg-muted outline-1 outline-foreground/20 active:cursor-grabbing"
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const box = e.currentTarget.getBoundingClientRect();
          move((e.clientX - drag.current.x) / box.width, (e.clientY - drag.current.y) / box.height);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}
      />
      <div className="grid gap-1">
        {([["zoom", ZOOM], ["wide", STRETCH], ["tall", STRETCH]] as const).map(([key, { min, max }]) => {
          const at = notch(placement[key]);
          const set = (to: number) => setPlacement({ ...placement, [key]: Math.exp(Math.min(notch(max), Math.max(notch(min), to)) / 100) });
          return (
            <div key={key}>
              <div className="flex justify-between gap-3">
                <label htmlFor={`${id}-${key}`} className="font-semibold">{t(key)}</label>
                <span aria-hidden className="text-muted-foreground tabular-nums">{Math.round(placement[key] * 100)} %</span>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" className="-ml-2 shrink-0" aria-label={t("less", { name: t(key) })} disabled={at <= notch(min)} onClick={() => set(at - NUDGE)}><Minus aria-hidden /></Button>
                {/* Logaritmicky: zmenšování má stejně jemný krok jako zvětšování. */}
                <input
                  id={`${id}-${key}`} type="range" min={notch(min)} max={notch(max)} step={1} value={at} aria-valuetext={`${Math.round(placement[key] * 100)} %`}
                  onChange={(e) => { const to = Number(e.target.value); set(Math.abs(to) < 3 ? 0 : to); }} className="h-11 w-full min-w-0 accent-primary"
                />
                <Button variant="ghost" size="icon" className="-mr-2 shrink-0" aria-label={t("more", { name: t(key) })} disabled={at >= notch(max)} onClick={() => set(at + NUDGE)}><Plus aria-hidden /></Button>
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
        <Button disabled={!image} onClick={() => canvas.current && onDone(canvas.current, encodeCard(canvas.current))}>{t("use")}</Button>
        <Button variant="ghost" onClick={onCancel}>{t("cancel")}</Button>
      </div>
    </div>
  );
}
