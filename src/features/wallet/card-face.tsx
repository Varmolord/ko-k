import { textOn } from "@/lib/card-image";
import type { WalletCard } from "@/lib/deals";
import { cn } from "@/lib/utils";

/** Karta tak, jak vypadá v peněžence: barva s názvem, nebo celý vlastní obrázek. Jiný tvar než karta doplní po stranách barva. */
export function CardFace({ card, className }: { card: Pick<WalletCard, "name" | "color" | "image">; className?: string }) {
  return (
    <span style={{ background: card.color, color: textOn(card.color) }} className={cn("relative flex aspect-[1.586] w-full items-end overflow-hidden rounded-xl p-4 text-left text-lg leading-tight font-bold outline-1 -outline-offset-1 outline-foreground/15", className)}>
      {card.image
        // eslint-disable-next-line @next/next/no-img-element -- obrázek je uložený přímo v kartě, není co optimalizovat
        ? <><img src={card.image} alt="" className="absolute inset-0 size-full object-contain" /><span className="sr-only">{card.name}</span></>
        : <span className="line-clamp-3 min-w-0 break-words">{card.name}</span>}
    </span>
  );
}
