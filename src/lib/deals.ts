import { couponStatus } from "./coupons";
import type { Coupon, WalletItem } from "./schemas";
import { normalizeText } from "./text";

export type WalletCoupon = Extract<WalletItem, { kind: "coupon" }>;
export type WalletCard = Extract<WalletItem, { kind: "card" }>;

/** "www.planeo.cz" → "planeo". U domén druhého řádu jako co.uk bere název před nimi. */
export function hostLabel(host: string): string {
  const parts = host.toLowerCase().split(".");
  parts.pop();
  if (parts.length > 1 && /^(co|com|org|net)$/.test(parts.at(-1)!)) parts.pop();
  return parts.at(-1) ?? "";
}

/** Shoda obchodu: stejný název, nebo doména obchodu. Podobnost nestačí, sleva by se započítala jinde. */
export function sameStore(a: string, b: string): boolean {
  const key = (s: string) => {
    const text = normalizeText(s).replace(/^https?:\/\//, "").split("/")[0]!.trim();
    return (/^[\w.-]+\.[a-z]{2,}$/.test(text) ? hostLabel(text) : text).replace(/[^a-z0-9]/g, "");
  };
  const [x, y] = [key(a), key(b)];
  return x !== "" && x === y;
}

export function discounted(price: number, discount: Coupon["discount"]): number | null {
  if (discount.type === "other") return null;
  const value = discount.type === "percent" ? price * (1 - discount.value / 100) : price - discount.value;
  return Math.max(0, Math.round(value * 100) / 100);
}

export type Deal = {
  coupon: WalletCoupon;
  /** Cena po slevě. */
  price: number;
  /** "applied": podmínky jde ověřit a platí. "check": cena platí jen při splnění podmínek, které aplikace ověřit neumí. */
  state: "applied" | "check" | "min";
};

/**
 * Nejlepší sleva na jeden produkt. Slevy se nesčítají: obchody to většinou nedovolují
 * a na kupónu to nejde ověřit. Do ceny se počítá jen stav "applied".
 */
export function bestDeal(product: { price: number | null; store: string | null }, coupons: WalletCoupon[], today: string): Deal | null {
  const { price, store } = product;
  if (price === null || !store) return null;
  const deals = coupons.flatMap((coupon): Deal[] => {
    const status = couponStatus(coupon, today);
    if (status === "used" || status === "expired" || !sameStore(coupon.store, store)) return [];
    const after = discounted(price, coupon.discount);
    if (after === null || after >= price) return [];
    const state = coupon.minPurchase !== null && price < coupon.minPurchase ? "min" : coupon.conditions || coupon.category ? "check" : "applied";
    return [{ coupon, price: after, state }];
  });
  const rank = { applied: 0, check: 1, min: 2 };
  return deals.sort((a, b) => rank[a.state] - rank[b.state] || a.price - b.price)[0] ?? null;
}

export type StoreDeals = { store: string; cards: WalletCard[]; coupons: WalletCoupon[] };

/** Karty a platné slevy po obchodech. Obchody ze seznamu jsou první, pak nejbližší konec platnosti. */
export function dealsByStore(wallet: WalletItem[], listStores: string[], today: string): StoreDeals[] {
  const groups: StoreDeals[] = [];
  const group = (store: string) => {
    let found = groups.find((g) => sameStore(g.store, store));
    if (!found) groups.push((found = { store, cards: [], coupons: [] }));
    return found;
  };
  for (const item of wallet) {
    if (item.kind === "card") group(item.name).cards.push(item);
    else if (["active", "expiring"].includes(couponStatus(item, today))) group(item.store).coupons.push(item);
  }
  const wanted = (g: StoreDeals) => Number(!listStores.some((s) => sameStore(s, g.store)));
  const ends = (g: StoreDeals) => g.coupons.map((c) => c.validUntil ?? "9999").sort()[0] ?? "99999";
  return groups.sort((a, b) => wanted(a) - wanted(b) || ends(a).localeCompare(ends(b)));
}

/** Slevy, které se týkají něčeho na seznamu: stejný obchod, nebo stejné oddělení. */
export function dealsForItems<T extends { store: string | null; category: string; done: boolean }>(
  items: T[], wallet: WalletItem[], today: string,
): { coupon: WalletCoupon; item: T }[] {
  return wallet.flatMap((coupon) => {
    if (coupon.kind !== "coupon" || !["active", "expiring"].includes(couponStatus(coupon, today))) return [];
    const item = items.find((i) => !i.done && couponFits(coupon, i));
    return item ? [{ coupon, item }] : [];
  });
}

/** Sleva jiného obchodu, než kde se má věc koupit, se nehodí nikdy. Jinak musí sedět oddělení nebo obchod. */
export function couponFits(coupon: Pick<WalletCoupon, "store" | "category">, item: { store: string | null; category: string }): boolean {
  if (item.store && !sameStore(item.store, coupon.store)) return false;
  return coupon.category ? coupon.category === item.category : item.store !== null;
}
