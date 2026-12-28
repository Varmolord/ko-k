import { getTranslations } from "next-intl/server";
import { samplePublicCoupons } from "@/data/samples";
import type { CouponProvider } from "./types";

/** Smyšlené kupóny na ukázku, dokud provozovatel nepřipojí skutečný zdroj. */
export const sampleCouponProvider: CouponProvider = {
  id: "ukazka",
  name: "Ukázková data",
  sample: true,
  async load(today) {
    const t = await getTranslations("samples");
    return samplePublicCoupons(today).map((c) => ({ ...c, store: t(`stores.${c.store}`), conditions: t(`coupons.${c.id}`), url: null }));
  },
};
