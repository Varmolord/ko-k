import { z } from "zod";
import { deviceRecord } from "./device-store";
import { walletItemSchema, type WalletItem } from "./schemas";

/** Peněženka hosta. Zůstává zašifrovaná v prohlížeči, na server nic z ní nejde. */
const record = deviceRecord("kosik.wallet.v1", z.array(walletItemSchema));
export type GuestWallet = { status: "loading" | "ok"; items: WalletItem[] };
const loading: GuestWallet = { status: "loading", items: [] };
let state = loading;
let started: Promise<void> | null = null;
const listeners = new Set<() => void>();

function update(items: WalletItem[]) {
  state = { status: "ok", items };
  for (const notify of listeners) notify();
}
const read = () => record.read().then((items) => update(items ?? []));

export const guestWallet = {
  get: () => state,
  getServer: () => loading,
  subscribe(notify: () => void) {
    listeners.add(notify);
    const changed = (e: StorageEvent) => {
      if (e.key === record.storageKey || e.key === null) void read();
    };
    window.addEventListener("storage", changed);
    void guestWallet.load();
    return () => {
      listeners.delete(notify);
      window.removeEventListener("storage", changed);
    };
  },
  load(): Promise<void> {
    started ??= read();
    return started;
  },
  /** Vrací false, když prohlížeč úložiště zakazuje. Položky pak vydrží jen do zavření stránky. */
  async set(change: (items: WalletItem[]) => WalletItem[]): Promise<boolean> {
    await guestWallet.load();
    const items = change(state.items);
    update(items);
    return record.write(items.length ? items : null);
  },
};
