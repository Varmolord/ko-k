import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { WalletView } from "@/features/wallet/wallet-view";
import { loadPublicCoupons } from "@/lib/coupon-providers";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("wallet"))("title") };
}

const query = z.object({ cast: z.enum(["karty", "slevy", "kupony"]).catch("karty"), karta: z.uuid().nullable().catch(null) });

export default async function Page({ searchParams }: PageProps<"/penezenka">) {
  const { cast, karta } = query.parse(await searchParams);
  return <WalletView key={`${cast}-${karta}`} tab={cast} card={karta} coupons={await loadPublicCoupons()} />;
}
