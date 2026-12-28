"use client";

import { createContext, use, useState, useSyncExternalStore, type ReactNode } from "react";
import * as api from "@/app/ucet/actions";
import type { Account } from "@/lib/account";
import { HEALTH_CONSENT_VERSION } from "@/lib/consents";
import { guestStore } from "@/lib/guest-store";
import { guestWallet } from "@/lib/guest-wallet";
import { emptyUserData, type Health, type ListItem, type Profile, type UserData, type WalletItem } from "@/lib/schemas";
import { addDish, type Need } from "@/lib/shopping-list";

type NewItem = Omit<ListItem, "id" | "done" | "uses">;

type UserDataContext = {
  /** false, dokud prohlížeč nenačte data hosta. */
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
  addItem: (item: NewItem) => void;
  /** Přidá suroviny jídla a stejné suroviny sloučí. */
  addDish: (dish: string, needs: Need[]) => void;
  updateItem: (id: string, patch: Partial<Pick<ListItem, "quantity" | "done">>) => void;
  removeItems: (ids: string[]) => void;
  replaceData: (data: UserData, wallet: WalletItem[] | null) => void;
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

export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // randomUUID chybí na http adresách v místní síti.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

const noSubscription = () => () => {};

/** Jedno rozhraní pro hosta (prohlížeč) i přihlášeného (Supabase). */
export function UserDataProvider({ account, accountsEnabled, today, children }: {
  account: Extract<Account, { status: "ok" }> | null;
  accountsEnabled: boolean;
  today: string;
  children: ReactNode;
}) {
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const guest = useSyncExternalStore(guestStore.subscribe, guestStore.get, () => emptyUserData);
  const [remote, setRemote] = useState(account?.data ?? emptyUserData);
  const local = useSyncExternalStore(guestWallet.subscribe, guestWallet.get, guestWallet.getServer);
  const [remoteWallet, setRemoteWallet] = useState(account?.wallet ?? null);
  const [saveFailed, setSaveFailed] = useState(false);
  const data = account ? remote : guest;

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

  const value: UserDataContext = {
    today,
    wallet: account ? (remoteWallet ?? []) : local.items,
    walletStatus: account ? (remoteWallet ? "ok" : "off") : local.status,
    guestWalletItems: local.items,
    saveWalletItem: (item) =>
      changeWallet((all) => (all.some((i) => i.id === item.id) ? all.map((i) => (i.id === item.id ? item : i)) : [...all, item]), () => api.saveWalletItem(item)),
    removeWalletItem: (id) => changeWallet((all) => all.filter((i) => i.id !== id), () => api.deleteWalletItem(id)),
    ready, account, accountsEnabled, data, guest, saveFailed,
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
    addItem: (input) => {
      const item: ListItem = { ...input, name: input.name.slice(0, 80), id: newId(), done: false, uses: [] };
      void apply((d) => ({ ...d, items: [...d.items, item].slice(0, 500) }), () => api.saveItems([item]));
    },
    addDish: (dish, needs) => {
      const { items, changed } = addDish(data.items, dish, needs, newId);
      if (changed.length) void apply((d) => ({ ...d, items }), () => api.saveItems(changed));
    },
    updateItem: (id, patch) => {
      const current = data.items.find((i) => i.id === id);
      if (!current) return;
      const item = { ...current, ...patch };
      void apply((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? item : i)) }), () => api.saveItems([item]));
    },
    removeItems: (ids) => {
      if (ids.length === 0) return;
      void apply((d) => ({ ...d, items: d.items.filter((i) => !ids.includes(i.id)) }), () => api.deleteItems(ids));
    },
    replaceData: (next, wallet) => {
      setRemote(next);
      setRemoteWallet(wallet);
    },
  };
  return <Context value={value}>{children}</Context>;
}

export function useUserData(): UserDataContext {
  const value = use(Context);
  if (!value) throw new Error("useUserData musí být uvnitř UserDataProvider");
  return value;
}
