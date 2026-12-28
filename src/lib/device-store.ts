import type { z } from "zod";

/**
 * Šifrované záznamy v prohlížeči. V localStorage je jen šifrovaný text, klíč leží
 * v IndexedDB a prohlížeč ho nikomu nevydá, ani naší stránce.
 */
const settle = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

let known: CryptoKey | null = null;
async function cryptoKey(create: boolean): Promise<CryptoKey | null> {
  if (known) return known;
  const open = indexedDB.open("kosik", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("keys");
  const db = await settle(open);
  try {
    // Klíč vznikne předem, protože čtení a zápis musí proběhnout v jedné transakci: jinak by si ho dvě okna přepsala.
    const fresh = create ? await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]) : null;
    const keys = db.transaction("keys", create ? "readwrite" : "readonly").objectStore("keys");
    const found = await settle<CryptoKey | undefined>(keys.get("wallet"));
    if (!found && fresh) await settle(keys.put(fresh, "wallet"));
    known = found ?? fresh;
    return known;
  } finally {
    db.close();
  }
}

export function deviceRecord<S extends z.ZodType>(storageKey: string, schema: S) {
  let queue: Promise<unknown> = Promise.resolve();
  const write = async (value: z.output<S> | null) => {
    if (value === null) return localStorage.removeItem(storageKey);
    const key = (await cryptoKey(true))!;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(value))));
    let binary = "";
    for (const byte of [...iv, ...sealed]) binary += String.fromCharCode(byte);
    localStorage.setItem(storageKey, btoa(binary));
  };
  return {
    storageKey,
    async read(): Promise<z.output<S> | null> {
      try {
        const stored = localStorage.getItem(storageKey);
        const key = stored && (await cryptoKey(false));
        if (!stored || !key) return null;
        const bytes = Uint8Array.from(atob(stored), (c) => c.charCodeAt(0));
        const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
        return schema.parse(JSON.parse(new TextDecoder().decode(plain)));
      } catch {
        return null;
      }
    },
    /** Zápisy jdou po sobě. Vrací false, když prohlížeč úložiště zakazuje. */
    write(value: z.output<S> | null): Promise<boolean> {
      const saving = queue.then(() => write(value));
      queue = saving.catch(() => {});
      return saving.then(() => true, () => false);
    },
  };
}
