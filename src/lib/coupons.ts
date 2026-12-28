import { daysBetween } from "./dates";
import type { PublicCoupon } from "./schemas";

export type CouponStatus = "active" | "expiring" | "used" | "expired";
export const EXPIRING_DAYS = 3;

/** Poslední den platnosti ještě platí. Bez data platnosti je sleva aktivní. */
export function couponStatus(coupon: { used: boolean; validUntil: string | null }, today: string): CouponStatus {
  if (coupon.used) return "used";
  if (coupon.validUntil === null) return "active";
  const left = daysBetween(today, coupon.validUntil);
  if (left < 0) return "expired";
  return left <= EXPIRING_DAYS ? "expiring" : "active";
}

/** Spolehlivost 0–1. Vyhlazení brání tomu, aby jediný hlas přebil desítky jiných. */
export function reliability({ worked, failed }: Pick<PublicCoupon, "worked" | "failed">): number {
  return (worked + 1) / (worked + failed + 2);
}

/** Řadí jen podle spolehlivosti. Provize do pořadí nevstupuje. */
export function sortByReliability<T extends Pick<PublicCoupon, "worked" | "failed">>(coupons: T[]): T[] {
  return [...coupons].sort((a, b) => reliability(b) - reliability(a));
}
