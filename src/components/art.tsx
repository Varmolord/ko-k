import { Apple, Croissant, CupSoda, Cookie, Milk, Package, SprayCan, ShoppingBag, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { artFor, type ArtName } from "@/lib/art";
import { artVersion } from "@/lib/art-names";
import type { Category } from "@/lib/schemas";
import { cn } from "@/lib/utils";

const icons: Record<Category, LucideIcon> = {
  produce: Apple, dairy: Milk, bakery: Croissant, pantry: Package, snacks: Cookie, drinks: CupSoda, household: SprayCan, other: ShoppingBag,
};

/** Kreslený obrázek z public/art.svg. Vždycky jen doprovází text, čtečka ho přeskočí. */
export function Art({ name, className }: { name: ArtName; className?: string }) {
  return <svg aria-hidden focusable="false" className={className}><use href={`/art.svg?v=${artVersion}#${name}`} /></svg>;
}

/** Obrázek zboží na barevném podkladu. Neznámé zboží má ikonu oddělení. */
export function Tile({ name, category = "other", className }: { name: string; category?: Category; className?: string }) {
  const art = artFor(name);
  const Icon = icons[category];
  return (
    <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl bg-tile", className)}>
      {art ? <Art name={art} className="size-[74%]" /> : <Icon className="size-1/2 text-muted-foreground" aria-hidden />}
    </span>
  );
}

/** Porcelánový talíř s jídlem, ve tmě tmavá kamenina. */
export function Plate({ art, className }: { art: ArtName | null; className?: string }) {
  return (
    <span className={cn("relative grid size-14 shrink-0 place-items-center", className)}>
      <svg aria-hidden focusable="false" viewBox="0 0 200 200" className="absolute inset-0 size-full">
        <circle cx="100" cy="100" r="98" fill="var(--plate)" />
        <circle cx="100" cy="100" r="87" fill="none" stroke="var(--plate-rim)" strokeWidth="8" strokeDasharray="4 10.02" strokeLinecap="round" />
        <circle cx="100" cy="100" r="73" fill="var(--plate-inner)" stroke="var(--border)" strokeWidth="2" />
      </svg>
      {art ? <Art name={art} className="relative size-[62%]" /> : <UtensilsCrossed className="relative size-[30%] text-muted-foreground" aria-hidden />}
    </span>
  );
}
