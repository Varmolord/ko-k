"use client";

import { createContext, use, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import * as api from "@/app/ucet/actions";
import { NoticeBar } from "@/components/notice";
import { useListSteps } from "@/components/use-list-steps";
import type { Account } from "@/lib/account";
import { HEALTH_CONSENT_VERSION } from "@/lib/consents";
import { guestStore } from "@/lib/guest-store";
import { guestWallet } from "@/lib/guest-wallet";
import { emptyUserData, type Health, type Profile, type UserData, type WalletItem } from "@/lib/schemas";
import { itemActions, storeActions, type ItemActions } from "@/lib/item-actions";
import { purchaseHistory } from "@/lib/purchase-history";
import type { NewItem } from "@/lib/shopping-list";
import { listTransport } from "@/lib/list-api";
import type { RealtimeConfig } from "@/lib/list-live";
import { createListStore, emptyOutbox, isEmpty, overlay, type ListState, type ListStore } from "@/lib/list-sync";
import { offlineAccount, sharedLists } from "@/lib/offline-store";

type UserDataContext = ItemActions & {
  /** Přidání odjinud než ze seznamu. Když věc na seznamu už je, řekne to a zvýší počet. */
  addItem: (item: NewItem) => void;
  /** false, dokud prohlížeč nenačte data hosta. Data účtu přijdou rovnou se stránkou. */
  ready: boolean;
  account: Extract<Account, { status: "ok" }> | null;
  accountsEnabled: boolean;
  data: UserData;
  /** Data hosta, která čekají na převod do účtu. */
  guest: UserData;
  saveFailed: boolean;
  /** Vrací true, až když je změna opravdu uložená. */
  saveProfile: (patch: Partial<Profile>) => Promise<boolean>;
  saveHealth: (health: Pick<Health, "allergies" | "diets"> | null) => Promise<boolean>;
  replaceData: (data: UserData, wallet: WalletItem[] | null) => void;
  /** Synchronizace vlastního seznamu, null u hosta. */
  list: { store: ListStore; state: ListState } | null;
  realtime: RealtimeConfig | null;
  /** Dnešek v Česku podle serveru, RRRR-MM-DD. */
  today: string;
  wallet: WalletItem[];
  /** "off": v účtu peněženka není zapnutá nebo ji nejde přečíst. */
  walletStatus: "loading" | "ok" | "off";
  guestWalletItems: WalletItem[];
  saveWalletItem: (item: WalletItem) => Promise<boolean>;
  removeWalletItem: (id: string) => Promise<boolean>;
};

const Context = createContext<UserDataContext | null>(null);

const noSubscription = () => () => {};
const noList = () => null;

/** Jedno rozhraní pro hosta (prohlížeč) i přihlášeného (Supabase). */
export function UserDataProvider({ account, accountsEnabled, realtime, today, children }: {
  account: Extract<Account, { status: "ok" }> | null;
  accountsEnabled: boolean;
  realtime: RealtimeConfig | null;
  today: string;
  children: ReactNode;
}) {
  const ready = useSyncExternalStore(noSubscription, () => true, () => account !== null);
  const guest = useSyncExternalStore(guestStore.subscribe, guestStore.get, () => emptyUserData);
  const [remote, setRemote] = useState(account?.data ?? emptyUserData);
  const local = useSyncExternalStore(guestWallet.subscribe, guestWallet.get, guestWallet.getServer);
  const [remoteWallet, setRemoteWallet] = useState(account?.wallet ?? null);
  const [saveFailed, setSaveFailed] = useState(false);
  const userId = account?.userId ?? null;
  const [store] = useState(() => (account ? createListStore({ items: account.data.items }, listTransport({ user: account.userId })) : null));
  const listState = useSyncExternalStore(store?.subscribe ?? noSubscription, store?.get ?? noList, store?.get ?? noList);
  const data: UserData = account ? { ...remote, items: listState?.items ?? [] } : guest;
  const [restored, setRestored] = useState(false);

  // Změny z minula, které se nestihly uložit, nejdřív převezmeme. Teprve pak smíme offline kopii přepsat.
  useEffect(() => {
    void sharedLists.flush();
    if (!store || !userId) return;
    let active = true;
    void offlineAccount.read().then((copy) => {
      if (!active) return;
      if (copy?.userId === userId && !isEmpty(copy.outbox)) store.adopt(copy.outbox);
      setRestored(true);
    });
    const retry = () => {
      if (!isEmpty(store.get().outbox)) void store.refresh();
    };
    window.addEventListener("online", retry);
    const timer = setInterval(retry, 15_000);
    return () => {
      active = false;
      window.removeEventListener("online", retry);
      clearInterval(timer);
    };
  }, [store, userId]);

  // Nový účet přebírá historii hosta sám, stejně jako ostatní data z vyzkoušení.
  const fresh = account !== null && !account.hasProfile;
  useEffect(() => {
    purchaseHistory.setViewer(userId);
    if (userId && fresh) void purchaseHistory.adopt(userId);
  }, [userId, fresh]);

  useEffect(() => {
    if (!restored || !userId || !listState) return;
    void offlineAccount.write({ userId, savedAt: new Date().toISOString(), items: listState.items, outbox: listState.outbox, wallet: remoteWallet ?? [] });
  }, [restored, userId, listState, remoteWallet]);

  /** Změnu ukáže hned. U účtu ji pak uloží na server a případnou chybu ohlásí. */
  const apply = async (change: (data: UserData) => UserData, save: () => Promise<api.Result>): Promise<boolean> => {
    if (!account) {
      guestStore.set(change(guestStore.get()));
      return true;
    }
    setRemote(change);
    const { ok } = await save().catch(() => ({ ok: false }));
    if (!ok) setSaveFailed(true);
    return ok;
  };

  /** Peněženka čeká na výsledek: uživatel musí vědět, že karta je opravdu uložená. */
  const changeWallet = async (change: (items: WalletItem[]) => WalletItem[], save: () => Promise<api.Result>): Promise<boolean> => {
    if (!account) return guestWallet.set(change);
    const { ok } = await save().catch(() => ({ ok: false }));
    if (ok) setRemoteWallet((items) => change(items ?? []));
    return ok;
  };

  const actions = store
    ? storeActions(store)
    : itemActions(() => guestStore.get().items, (change) => guestStore.set({ ...guestStore.get(), items: overlay(guestStore.get().items, { ...emptyOutbox, ...change }) }));

  const steps = useListSteps(actions);

  const value: UserDataContext = {
    today, realtime,
    list: store && listState ? { store, state: listState } : null,
    wallet: account ? (remoteWallet ?? []) : local.items,
    walletStatus: account ? (remoteWallet ? "ok" : "off") : local.status,
    guestWalletItems: local.items,
    saveWalletItem: (item) =>
      changeWallet((all) => (all.some((i) => i.id === item.id) ? all.map((i) => (i.id === item.id ? item : i)) : [...all, item]), () => api.saveWalletItem(item)),
    removeWalletItem: (id) => changeWallet((all) => all.filter((i) => i.id !== id), () => api.deleteWalletItem(id)),
    ready, account, accountsEnabled, data, guest, saveFailed: saveFailed || listState?.status === "refused",
    saveProfile: (patch) => {
      const profile = { ...data.profile, ...patch };
      return apply((d) => ({ ...d, profile }), () => api.saveProfile(profile));
    },
    saveHealth: (health) =>
      apply(
        (d) => ({
          ...d,
          health: health && { ...health, consentVersion: HEALTH_CONSENT_VERSION, consentedAt: new Date().toISOString() },
        }),
        () => (health ? api.saveHealth({ ...health, consent: true }) : api.removeHealth()),
      ),
    ...actions,
    addItem: (item) => steps.add([item], { quiet: true }),
    replaceData: (next, wallet) => {
      // Volá se po převodu dat hosta do účtu.
      if (userId) void purchaseHistory.adopt(userId);
      setRemote(next);
      store?.replace(next.items);
      setRemoteWallet(wallet);
    },
  };
  return <Context value={value}>{children}<NoticeBar /></Context>;
}

export function useUserData(): UserDataContext {
  const value = use(Context);
  if (!value) throw new Error("useUserData musí být uvnitř UserDataProvider");
  return value;
}
