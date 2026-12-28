"use client";

import { useTranslations } from "next-intl";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUserData } from "@/components/user-data";
import type { PublicCoupons } from "@/lib/coupon-providers";
import { Cards } from "./cards";
import { MyDiscounts } from "./discounts";
import { FindCoupons } from "./find-coupons";

export const walletTabs = { karty: "cards", slevy: "mine", kupony: "find" } as const;

export function WalletView({ tab, card, coupons }: { tab: keyof typeof walletTabs; card: string | null; coupons: PublicCoupons }) {
  const t = useTranslations("wallet");
  const { walletStatus } = useUserData();
  const own = (content: React.ReactNode) =>
    walletStatus === "loading" ? <p role="status">{t("loadingWallet")}</p>
      : walletStatus === "off" ? <p role="alert" className="max-w-prose font-semibold">{t("off")}</p> : content;
  return (
    <div className="grid gap-8">
      <h1>{t("title")}</h1>
      <Tabs defaultValue={tab} className="gap-8">
        <TabsList className="w-full sm:w-fit">
          {(Object.keys(walletTabs) as (keyof typeof walletTabs)[]).map((v) => (
            <TabsTrigger key={v} value={v} className="px-2 sm:px-4">{t(walletTabs[v])}</TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="karty">{own(<Cards open={card} />)}</TabsContent>
        <TabsContent value="slevy">{own(<MyDiscounts />)}</TabsContent>
        <TabsContent value="kupony"><FindCoupons data={coupons} /></TabsContent>
      </Tabs>
    </div>
  );
}
