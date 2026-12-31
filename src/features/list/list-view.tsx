"use client";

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
import { isMembership } from "@/lib/list-api";
import { Invites } from "@/components/invites";
import { HaveAtHome } from "@/features/pantry/pantry-card";
import { ProductShelf } from "@/features/products/product-shelf";
import { AddButton, AddDialog } from "@/features/add/add-button";
import { Cheapest } from "./cheapest";
import { Folders } from "./folders";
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
    void sharedLists.read().then((all) => setShared(all.map((l) => l.token).filter((k) => !isMembership(k))));
  }, []);

  const coupons = profile.dealAlerts ? wallet.filter((i): i is WalletCoupon => i.kind === "coupon" && ["active", "expiring"].includes(couponStatus(i, today))) : [];

  if (!ready) return <h1>{t("title")}</h1>;
  const saving = profile.goals.includes("save");
  return (
    <div className="grid gap-5">
      <Invites />
      <Folders />
      <ListBody
        key={lists.active?.id ?? "hlavni"}
        heading={<ListSwitcher />} listName={lists.active?.name ?? null} lists={[{ id: null, name: t("title") }, ...lists.others]}
        action={
          <ShareList key={lists.active?.id} />
        }
        adder={{ button: (store) => <AddButton store={store} />, dialog: (props) => <AddDialog {...props} /> }}
        below={<Link href="/historie" className="inline-flex min-h-11 items-center text-[0.9375rem] font-semibold text-primary underline underline-offset-4">{history("title")}</Link>}
        coupons={coupons} shopping={inStore}
        onShoppingEnd={() => {
          setInStore(false);
          window.history.replaceState(null, "", "/seznam");
        }}
        /* Kdo chce hlavně ušetřit, vidí porovnání obchodů hned nahoře. */
        lead={saving && <Cheapest items={items} />}
        title={lists.active?.name ?? t("title")} items={items} state={list?.state} actions={user}
        note={
          <>
            <HaveAtHome />
            {shared.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {shared.map((token, i) => (
                  <li key={token}><Button asChild variant="outline"><Link href={`/sdileny#${token}`}>{shared.length > 1 ? t("sharedN", { n: i + 1 }) : t("shared")}</Link></Button></li>
                ))}
              </ul>
            )}
            {!saving && <Cheapest items={items} />}
            <StoreDeals />
          </>
        }
        empty={<div className="grid gap-8"><Empty title={t("empty")} text={t("emptyText")} /><ProductShelf /></div>}
      />
    </div>
  );
}
