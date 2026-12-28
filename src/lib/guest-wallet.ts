import { z } from "zod";
import { walletItemSchema, type WalletItem } from "./schemas";

/**
 * Peněženka hosta. V localStorage je jen šifrovaný text, klíč leží v IndexedDB
 * a prohlížeč ho nikomu nevydá. Na server nic z toho nejde.
 */
const KEY = "kosik.wallet.v1";
export type GuestWallet = { status: "loading" | "ok"; items: WalletItem[] };
const loading: GuestWallet = { status: "loading", items: [] };
let state = loading;
let started: Promise<void> | null = null;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

function update(items: WalletItem[]) {
  state = { status: "ok", items };
  for (const notify of listeners) notify();
}

const settle = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function cryptoKey(create: boolean): Promise<CryptoKey | null> {
  const open = indexedDB.open("kosik", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("keys");
  const db = await settle(open);
  try {
    const found = await settle<CryptoKey | undefined>(db.transaction("keys").objectStore("keys").get("wallet"));
    if (found || !create) return found ?? null;
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    await settle(db.transaction("keys", "readwrite").objectStore("keys").put(key, "wallet"));
    return key;
  } finally {
    db.close();
  }
}

async function read(): Promise<WalletItem[]> {
  try {
    const stored = localStorage.getItem(KEY);
    const key = stored && (await cryptoKey(false));
    if (!stored || !key) return [];
    const bytes = Uint8Array.from(atob(stored), (c) => c.charCodeAt(0));
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
    return z.array(walletItemSchema).parse(JSON.parse(new TextDecoder().decode(plain)));
  } catch {
    return [];
  }
}

async function write(items: WalletItem[]) {
  if (items.length === 0) return localStorage.removeItem(KEY);
  const key = (await cryptoKey(true))!;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(items))));
  let binary = "";
  for (const byte of [...iv, ...sealed]) binary += String.fromCharCode(byte);
  localStorage.setItem(KEY, btoa(binary));
}

export const guestWallet = {
  get: () => state,
  getServer: () => loading,
  subscribe(notify: () => void) {
    listeners.add(notify);
    const changed = (e: StorageEvent) => {
      if (e.key === KEY || e.key === null) void read().then(update);
    };
    window.addEventListener("storage", changed);
    void guestWallet.load();
    return () => {
      listeners.delete(notify);
      window.removeEventListener("storage", changed);
    };
  },
  load(): Promise<void> {
    started ??= read().then(update);
    return started;
  },
  /** Vrací false, když prohlížeč úložiště zakazuje. Položky pak vydrží jen do zavření stránky. */
  async set(change: (items: WalletItem[]) => WalletItem[]): Promise<boolean> {
    await guestWallet.load();
    const items = change(state.items);
    update(items);
    const saving = queue.then(() => write(items));
    queue = saving.catch(() => {});
    return saving.then(() => true, () => false);
  },
};
