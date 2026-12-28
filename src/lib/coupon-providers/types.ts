import type { PublicCoupon } from "../schemas";

/** Kupón ze zdroje, ještě bez hlasů a bez předpony zdroje v `id`. */
export type ProvidedCoupon = Omit<PublicCoupon, "source">;

/**
 * Zdroj veřejných kupónů. Obsah kupónových webů se nestahuje, adaptér smí číst jen
 * zdroj určený k předávání: affiliate feed, oficiální API nebo vlastní data.
 */
export interface CouponProvider {
  readonly id: string;
  readonly name: string;
  /** Smyšlená data se v aplikaci viditelně označí. */
  readonly sample: boolean;
  /** null = zdroj neodpověděl. */
  load(today: string): Promise<ProvidedCoupon[] | null>;
}
