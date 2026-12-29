"use client";

import { useState } from "react";
import { Tile } from "@/components/art";
import type { Category } from "@/lib/schemas";
import { cn } from "@/lib/utils";

/** Malá fotka výrobku. Když chybí nebo se nenačte, ukáže kreslený obrázek. */
export function ProductPhoto({ src, name, category, className }: { src: string | null | undefined; name: string; category?: Category; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) return <Tile name={name} category={category} className={className} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- cizí fotky nepřeukládáme
    <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(src)} className={cn("size-12 shrink-0 rounded-2xl bg-white object-contain p-1", className)} />
  );
}
