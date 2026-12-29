import { z } from "zod";
import type { Transport } from "./list-sync";
import { listItemSchema, MAX_ITEMS_TOTAL, userListSchema } from "./schemas";

/** 32 náhodných bajtů v base64url. */
export const shareTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
/** Klíč sdíleného seznamu v zařízení a v adrese: token odkazu, nebo id členství. */
export const sharedKeySchema = z.union([shareTokenSchema, z.uuid()]);
export const isMembership = (key: string) => z.uuid().safeParse(key).success;
export const sharedRef = (key: string) => (isMembership(key) ? { member: key } : { token: key });

export const syncRequestSchema = z.object({
  /** Čí změny to jsou: vlastní seznam přihlášeného, sdílený odkaz, nebo seznam, na který mě někdo přizval. */
  list: z.union([z.object({ user: z.uuid() }), z.object({ member: z.uuid() }), z.object({ token: shareTokenSchema })]),
  save: z.array(listItemSchema).max(MAX_ITEMS_TOTAL),
  remove: z.array(z.uuid()).max(MAX_ITEMS_TOTAL),
});
export const syncReplySchema = z.object({ items: z.array(listItemSchema), channel: z.uuid().nullable(), lists: z.array(userListSchema).nullable().default(null) });

export function listTransport(list: z.infer<typeof syncRequestSchema>["list"]): Transport {
  return async (outbox) => {
    const response = await fetch("/api/seznam", {
      method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
      body: JSON.stringify({ list, ...outbox }), signal: AbortSignal.timeout(12_000),
    });
    // Nepřečtená odpověď by držela spojení otevřené.
    if (!response.ok) await response.body?.cancel();
    // Výpadek serveru se chová jako výpadek sítě: změny počkají.
    if (response.status >= 500 || response.status === 429) throw new Error("nedostupné");
    if (!response.ok) return { ok: false, gone: response.status === 410 };
    return { ok: true, ...syncReplySchema.parse(await response.json()) };
  };
}
