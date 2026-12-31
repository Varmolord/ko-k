"use client";

import { createContext, use, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import * as api from "@/app/ucet/actions";
import { NoticeBar } from "@/components/notice";
import { useListSteps } from "@/components/use-list-steps";
import type { Account } from "@/lib/account";
import { HEALTH_CONSENT_VERSION } from "@/lib/consents";
import { guestStore } from "@/lib/guest-store";
import { guestWallet } from "@/lib/guest-wallet";
import { activeList } from "@/lib/active-list";
import { purchaseLog } from "@/lib/purchase-log";
import { pantryBook } from "@/lib/pantry-book";
import { recipeBook } from "@/lib/recipe-book";
import { emptyUserData, MAX_LISTS, type Health, type Profile, type UserData, type UserList, type WalletItem } from "@/lib/schemas";
import { itemActions, newId, storeActions, type ItemActions } from "@/lib/item-actions";
import { purchaseHistory } from "@/lib/purchase-history";
import type { NewItem } from "@/lib/shopping-list";
import { listTransport } from "@/lib/list-api";
import type { RealtimeConfig } from "@/lib/list-live";
import { createListStore, emptyOutbox, isEmpty, overlay, type ListState, type ListStore } from "@/lib/list-sync";
import { offlineAccount, sharedLists } from "@/lib/offline-store";

type Lists = {
  /** false = účet umí jen hlavní seznam, databázi chybí migrace. */
  available: boolean;
  others: UserList[];
  /** Otevřený seznam, null = hlavní. */
  active: UserList | null;
  /** Položky ze všech seznamů. */
  items: UserData["items"];
  full: boolean;
  open: (id: string | null) => void;
  /** Založí seznam a otevře ho. */
  create: (name: string) => Promise<boolean>;
  rename: (list: UserList) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
};

type UserDataContext = ItemActions & {
  /** Přidání odjinud než ze seznamu. Když věc na seznamu už je, řekne to a zvýší počet. */
  addItem: (item: NewItem) => void;
  /** false, dokud prohlížeč nenačte data hosta. Data účtu přijdou rovnou se stránkou. */
  ready: boolean;
  account: Extract<Account, { status: "ok" }> | null;
  accountsEnabled: boolean;
  /** `items` jsou jen z otevřeného seznamu, všechny má `lists.items`. */
  data: UserData;
  /** Data hosta, která čekají na převod do účtu. */
  guest: UserData;
  saveFailed: boolean;
  /** Vrací true, až když je změna opravdu uložená. */
  saveProfile: (patch: Partial<Profile>) => Promise<boolean>;
  saveHealth: (health: Pick<Health, "allergies" | "diets"> | null) => Promise<boolean>;
  replaceData: (data: UserData, wallet: WalletItem[] | null, listsAvailable: boolean) => void;
  /** Synchronizace vlastního seznamu, null u hosta. */
  list: { store: ListStore; state: ListState } | null;
  lists: Lists;
  /** Úpravy jiného než otevřeného seznamu. */
  actionsFor: (listId: string | null) => ItemActions;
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

/** Co vzniká v zařízení a s účtem se dorovná: historie nákupů, recepty a spíž. */
const syncedLogs = [purchaseLog, recipeBook, pantryBook];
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
  const [store] = useState(() => (account ? createListStore({ items: account.data.items, lists: account.listsAvailable ? account.data.lists : null }, listTransport({ user: account.userId })) : null));
  const listState = useSyncExternalStore(store?.subscribe ?? noSubscription, store?.get ?? noList, store?.get ?? noList);
  const opened = useSyncExternalStore(activeList.subscribe, activeList.get, () => null);
  const others = (account ? listState?.lists : guest.lists) ?? [];
  // Seznam mohl smazat jiný telefon, pak se vracíme na hlavní.
  const active = others.find((l) => l.id === opened) ?? null;
  const activeId = active?.id ?? null;
  const allItems = account ? (listState?.items ?? []) : guest.items;
  const data: UserData = { ...(account ? remote : guest), lists: others, items: allItems.filter((i) => i.listId === activeId) };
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
    for (const log of syncedLogs) log.setViewer(userId);
    if (!userId) return;
    if (fresh) {
      void purchaseHistory.adopt(userId);
      for (const log of syncedLogs) void log.adopt(userId);
    }
    for (const log of syncedLogs) void log.sync();
    const retry = () => {
      for (const log of syncedLogs) if (log.pending()) void log.sync();
    };
    window.addEventListener("online", retry);
    const timer = setInterval(retry, 60_000);
    return () => {
      window.removeEventListener("online", retry);
      clearInterval(timer);
    };
  }, [userId, fresh]);

  useEffect(() => {
    if (!restored || !userId || !listState) return;
    void offlineAccount.write({ userId, savedAt: new Date().toISOString(), items: listState.items, outbox: listState.outbox, wallet: remoteWallet ?? [], lists: listState.lists });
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

  const actionsFor = (listId: string | null) => (store
    ? storeActions(store, listId)
    : itemActions(() => guestStore.get().items, (change) => guestStore.set({ ...guestStore.get(), items: overlay(guestStore.get().items, { ...emptyOutbox, ...change }) }), listId));
  const actions = actionsFor(activeId);

  /** Seznamy účtu ukládá server hned, bez připojení je měnit nejde. */
  const changeLists = async (change: (lists: UserList[]) => UserList[], save: () => Promise<api.Result>): Promise<boolean> => {
    if (!store) {
      const before = guestStore.get();
      const lists = change(before.lists);
      guestStore.set({ ...before, lists, items: before.items.filter((i) => !i.listId || lists.some((l) => l.id === i.listId)) });
      return true;
    }
    const { ok } = await save().catch(() => ({ ok: false }));
    if (ok) store.setLists(change(store.get().lists ?? []));
    return ok;
  };
  const lists: Lists = {
    available: !account || listState?.lists !== null,
    others, active, items: allItems, full: others.length >= MAX_LISTS,
    open: activeList.set,
    create: async (name) => {
      const list = { id: newId(), name };
      const ok = await changeLists((all) => [...all, list], () => api.saveList(list));
      if (ok) activeList.set(list.id);
      return ok;
    },
    rename: (list) => changeLists((all) => all.map((l) => (l.id === list.id ? list : l)), () => api.saveList(list)),
    remove: async (id) => {
      const ok = await changeLists((all) => all.filter((l) => l.id !== id), () => api.deleteList(id));
      if (ok) {
        activeList.set(null);
        void store?.refresh();
      }
      return ok;
    },
  };

  const steps = useListSteps(actions);

  const value: UserDataContext = {
    today, realtime, lists, actionsFor,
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
    replaceData: (next, wallet, listsAvailable) => {
      // Volá se po převodu dat hosta do účtu.
      if (userId) {
        void purchaseHistory.adopt(userId);
        for (const log of syncedLogs) void log.adopt(userId).then(log.sync);
      }
      setRemote(next);
      store?.replace(next.items, listsAvailable ? next.lists : null);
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
