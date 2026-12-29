import type { ReactNode } from "react";
import { Plate } from "@/components/art";
import type { ArtName } from "@/lib/art";

/** Prázdná stránka nebo část stránky: obrázek, co se tu děje a kam dál. */
export function Empty({ art = "kosik", title, text, level = 2, children }: { art?: ArtName; title: string; text: string; level?: 1 | 2; children?: ReactNode }) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className="grid justify-items-center gap-3 py-6 text-center short:py-2">
      <Plate art={art} className="size-36 short:size-24" />
      <Heading>{title}</Heading>
      <p className="max-w-prose">{text}</p>
      {children}
    </div>
  );
}
