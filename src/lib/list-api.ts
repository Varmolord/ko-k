import { z } from "zod";
import type { Transport } from "./list-sync";
import { listItemSchema } from "./schemas";

/** 32 náhodných bajtů v base64url. */
export const shareTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const syncRequestSchema = z.object({
  /** Čí změny to jsou: vlastní seznam přihlášeného, nebo sdílený odkaz. */
  list: z.union([z.object({ user: z.uuid() }), z.object({ token: shareTokenSchema })]),
  save: z.array(listItemSchema).max(500),
  remove: z.array(z.uuid()).max(500),
});
export const syncReplySchema = z.object({ items: z.array(listItemSchema), channel: z.uuid().nullable() });

export function listTransport(list: z.infer<typeof syncRequestSchema>["list"]): Transport {
  return async (outbox) => {
    const response = await fetch("/api/seznam", {
      method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
      body: JSON.stringify({ list, ...outbox }), signal: AbortSignal.timeout(12_000),
    });
    // Výpadek serveru se chová jako výpadek sítě: změny počkají.
    if (response.status >= 500 || response.status === 429) throw new Error("nedostupné");
    if (!response.ok) return { ok: false, gone: response.status === 410 };
    return { ok: true, ...syncReplySchema.parse(await response.json()) };
  };
}
