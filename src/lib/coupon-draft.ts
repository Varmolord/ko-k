import { z } from "zod";
import { hostLabel } from "./deals";
import { categorySchema, type CodeType, type Coupon } from "./schemas";

/** Rozpracovaná sleva: nic se neuloží, dokud ji uživatel nezkontroluje. */
export type DraftField = "store" | "discount" | "code" | "validUntil" | "minPurchase" | "conditions" | "category";
export type CouponDraft = {
  store: string | null;
  discount: Coupon["discount"] | null;
  code: string | null;
  codeType: CodeType | null;
  validUntil: string | null;
  minPurchase: number | null;
  conditions: string | null;
  category: Coupon["category"];
  url: string | null;
  /** Pole, která má uživatel ověřit podle kupónu. */
  unsure: DraftField[];
};

export const emptyDraft: CouponDraft = {
  store: null, discount: null, code: null, codeType: null, validUntil: null, minPurchase: null, conditions: null, category: null, url: null, unsure: [],
};

/** Co smí vrátit AI. Rozsahy jsou volné, přísně se kontroluje až v cleanDraft. */
export const aiCouponsSchema = z.object({
  coupons: z.array(
    z.object({
      store: z.string().nullable(),
      discountType: z.enum(["percent", "amount", "other"]).nullable(),
      discountValue: z.number().nullable(),
      discountText: z.string().nullable(),
      code: z.string().nullable(),
      validUntil: z.string().nullable(),
      yearPrinted: z.boolean(),
      minPurchase: z.number().nullable(),
      conditions: z.string().nullable(),
      category: categorySchema.nullable(),
      unsure: z.array(z.enum(["store", "discount", "code", "validUntil", "minPurchase", "conditions"])),
    }),
  ),
});
export type AiCoupon = z.infer<typeof aiCouponsSchema>["coupons"][number];

const text = (value: string | null, max: number) => value?.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max) || null;
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
const safeDate = (value: string | null) => {
  try {
    return value && isDate(value) ? value : null;
  } catch {
    return null;
  }
};
const squash = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/** Převezme odpověď AI, vyhodí nesmysly a označí, co je potřeba ověřit. */
export function cleanDraft(raw: AiCoupon, today: string, source: { text?: string; barcode?: { value: string; type: CodeType } | null }): CouponDraft {
  const unsure = new Set<DraftField>(raw.unsure);
  const { discountType: type, discountValue: value } = raw;
  const label = text(raw.discountText, 60);
  const discount: Coupon["discount"] | null =
    type === "percent" && value !== null && value > 0 && value <= 100 ? { type, value }
      : type === "amount" && value !== null && value > 0 && value <= 1_000_000 ? { type, value }
        : label ? { type: "other", text: label } : null;
  if (discount === null || (type !== "other" && discount.type === "other")) unsure.add("discount");

  const validUntil = safeDate(raw.validUntil);
  if (raw.validUntil && !validUntil) unsure.add("validUntil");
  // Rok, který na kupónu není, si AI domyslela. Prošlé datum je často špatně přečtené.
  if (validUntil && (!raw.yearPrinted || validUntil < today)) unsure.add("validUntil");

  let code = text(raw.code, 100);
  let codeType: CodeType | null = null;
  if (source.text !== undefined && code && !squash(source.text).includes(squash(code))) {
    code = null;
    unsure.add("code");
  }
  if (source.barcode) {
    // Čárový kód přečetla knihovna přesně, má přednost před tím, co opsala AI.
    if (code && squash(code) !== squash(source.barcode.value)) unsure.add("code");
    code = source.barcode.value;
    codeType = source.barcode.type;
  } else if (code && source.text === undefined) unsure.add("code");

  const minPurchase = raw.minPurchase !== null && raw.minPurchase > 0 && raw.minPurchase <= 1_000_000 ? raw.minPurchase : null;
  const store = text(raw.store, 60);
  if (!store) unsure.add("store");
  return { store, discount, code, codeType, validUntil, minPurchase, conditions: text(raw.conditions, 500), category: raw.category, url: null, unsure: [...unsure] };
}

/** Samotný kód nebo odkaz jde přečíst bez AI. null = je to delší text. */
export function parseSimple(input: string): CouponDraft | null {
  const value = input.trim();
  if (/^(https?:\/\/|www\.)\S+$/i.test(value)) return { ...emptyDraft, ...fromLink(value) };
  return /^[\p{L}\d_-]{3,40}$/u.test(value) ? { ...emptyDraft, code: value } : null;
}

/** Obchod a kód z adresy. Stránku odkazu aplikace nestahuje. */
export function fromLink(input: string): Pick<CouponDraft, "store" | "code" | "url" | "unsure"> {
  const found = /(?:https?:\/\/|www\.)\S+/i.exec(input)?.[0].replace(/[),.;]+$/, "");
  try {
    const url = new URL(found!.replace(/^www\./i, "https://www."));
    const label = hostLabel(url.hostname);
    const code = [...url.searchParams].find(([k]) => /^(kod|code|coupon|kupon|voucher|poukaz|promo|promocode)$/i.test(k))?.[1]?.trim();
    return { store: label ? label.charAt(0).toUpperCase() + label.slice(1) : null, code: code && code.length <= 100 ? code : null, url: url.href.length <= 2000 ? url.href : null, unsure: ["store"] };
  } catch {
    return { store: null, code: null, url: null, unsure: [] };
  }
}
