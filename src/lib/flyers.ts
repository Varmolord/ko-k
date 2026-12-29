import { cardsForStore } from "./stores";
import type { WalletCard } from "./deals";

/**
 * Stránky s aktuálním letákem přímo u obchodů, ověřené 29. 12. 2026. Jen odkazujeme:
 * ceny z letáků ani z Kupi.cz nestahujeme, jejich podmínky to zakazují.
 */
export const flyers = [
  { store: "Albert", url: "https://www.albert.cz/aktualni-letaky" },
  { store: "Billa", url: "https://www.billa.cz/akcni-letaky" },
  { store: "Globus", url: "https://www.globus.cz/globus/letaky/aktualni" },
  { store: "Kaufland", url: "https://prodejny.kaufland.cz/letak.html" },
  { store: "Lidl", url: "https://www.lidl.cz/c/akcni-letak/s10008644" },
  { store: "Penny", url: "https://www.penny.cz/" },
  { store: "Tesco", url: "https://www.itesco.cz/akcni-nabidky/letaky-a-katalogy" },
  { store: "Rossmann", url: "https://www.rossmann.cz/obsah/akce-a-letaky" },
  { store: "Teta", url: "https://www.tetadrogerie.cz/akce/letak" },
] as const;
export const lidlCoupons = "https://www.lidl.cz/c/lidl-plus-kupony/a10063115";
export const eshopCoupons = "https://www.kupi.cz/kupony/";

export const dealSearch = (name: string) => `https://www.kupi.cz/hledej?${new URLSearchParams({ f: name.trim().slice(0, 80) })}`;

/** Obchody, ke kterým má člověk kartu, jdou napřed. Zbytek drží pořadí. */
export function flyersFor(cards: WalletCard[]) {
  const mine = (store: string) => Number(cardsForStore(cards, store).length > 0);
  return [...flyers].sort((a, b) => mine(b.store) - mine(a.store));
}
