"use client";

import { History } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useLiveList } from "@/components/live-list";
import { StoreDeals } from "@/components/store-deals";
import { Empty } from "@/components/empty";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { couponStatus } from "@/lib/coupons";
import type { WalletCoupon } from "@/lib/deals";
import { sharedLists } from "@/lib/offline-store";
import { ListBody } from "./list-body";
import { ListSwitcher } from "./list-switcher";
import { ShareList } from "./share-list";

export function ListView({ shopping }: { shopping: boolean }) {
  const t = useTranslations("list");
  const user = useUserData();
  const { ready, data: { items, profile }, wallet, today, list, lists } = user;
  const [inStore, setInStore] = useState(shopping);
  const history = useTranslations("history");
  const [shared, setShared] = useState<string[]>([]);
  useLiveList(list?.store ?? null, list?.state.channel ?? null);
  useEffect(() => {
    void sharedLists.read().then((all) => setShared(all.map((l) => l.token)));
  }, []);

  const coupons = profile.dealAlerts ? wallet.filter((i): i is WalletCoupon => i.kind === "coupon" && ["active", "expiring"].includes(couponStatus(i, today))) : [];

  if (!ready) return <h1>{t("title")}</h1>;
  return (
      <ListBody
        key={lists.active?.id ?? "hlavni"}
        heading={<ListSwitcher />} listName={lists.active?.name ?? null} lists={[{ id: null, name: t("title") }, ...lists.others]}
        action={
          <div className="flex shrink-0 gap-2">
            <Link href="/historie" aria-label={history("title")} className="grid size-12 place-items-center rounded-full bg-card text-primary hover:bg-accent"><History className="size-6" aria-hidden /></Link>
            <ShareList key={lists.active?.id} />
          </div>
        }
        coupons={coupons} shopping={inStore}
        onShoppingEnd={() => {
          setInStore(false);
          window.history.replaceState(null, "", "/seznam");
        }}
        title={lists.active?.name ?? t("title")} items={items} state={list?.state} actions={user}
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
        empty={<Empty title={t("empty")} text={t("emptyText")}><Button asChild><Link href="/pridat">{t("suggest")}</Link></Button></Empty>}
      />
  );
}
