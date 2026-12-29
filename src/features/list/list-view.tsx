"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useLiveList } from "@/components/live-list";
import { StoreDeals } from "@/components/store-deals";
import { Plate } from "@/components/art";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { couponStatus } from "@/lib/coupons";
import type { WalletCoupon } from "@/lib/deals";
import { sharedLists } from "@/lib/offline-store";
import { ListBody } from "./list-body";
import { ShareList } from "./share-list";

export function ListView({ shopping }: { shopping: boolean }) {
  const t = useTranslations("list");
  const { ready, data: { items, profile }, wallet, today, list, addItem, addDish, updateItem, removeItems, removeUses } = useUserData();
  const [shared, setShared] = useState<string[]>([]);
  useLiveList(list?.store ?? null, list?.state.channel ?? null);
  useEffect(() => {
    void sharedLists.read().then((all) => setShared(all.map((l) => l.token)));
  }, []);

  const coupons = profile.dealAlerts ? wallet.filter((i): i is WalletCoupon => i.kind === "coupon" && ["active", "expiring"].includes(couponStatus(i, today))) : [];

  if (!ready) return <h1>{t("title")}</h1>;
  return (
      <ListBody
        action={<ShareList />} coupons={coupons} shopping={shopping} onShoppingEnd={() => window.history.replaceState(null, "", "/seznam")}
        title={t("title")} items={items} state={list?.state} actions={{ addItem, addDish, updateItem, removeItems, removeUses }}
        note={
          <>
            {shared.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {shared.map((token, i) => (
                  <li key={token}><Button asChild variant="outline"><Link href={`/sdileny#${token}`}>{shared.length > 1 ? t("sharedN", { n: i + 1 }) : t("shared")}</Link></Button></li>
                ))}
              </ul>
            )}
            <StoreDeals />
          </>
        }
        empty={
          <div className="grid justify-items-center gap-3 py-6 text-center">
            <Plate art="kosik" className="size-36" />
            <h2>{t("empty")}</h2>
            <p>{t("emptyText")}</p>
            <Button asChild><Link href="/pridat">{t("suggest")}</Link></Button>
          </div>
        }
      />
  );
}
