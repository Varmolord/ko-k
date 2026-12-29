import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { itemRow, loadLists, type Session } from "./account";
import type { syncReplySchema, syncRequestSchema } from "./list-api";
import { LIVE_EVENT, liveTopic } from "./list-live";
import { readItems, type ListItem } from "./schemas";
import { supabaseConfig } from "./supabase/config";
import type { createClient } from "./supabase/server";

type Database = Session["supabase"];
type Changes = Pick<z.infer<typeof syncRequestSchema>, "save" | "remove">;
type Reply = z.infer<typeof syncReplySchema>;

/** Jen kód: zpráva databáze může citovat zadanou hodnotu a skončila by v záznamech serveru. */
export function check({ error }: { error: { code?: string } | null }) {
  if (error) throw new Error(`databáze ${error.code || "neodpověděla"}`);
}

export async function upsertItems(supabase: Database, userId: string, items: ListItem[], ignoreDuplicates = false) {
  const rows = items.map((i) => ({ user_id: userId, ...itemRow(i) }));
  const options = { onConflict: "id", ignoreDuplicates };
  const saved = await supabase.from("list_items").upsert(rows, options);
  if (saved.error?.code !== "PGRST204") return check(saved);
  // Novější sloupce ještě neexistují. Položky uložíme aspoň bez nich, seznam se nesmí ztratit.
  console.error("Databázi chybí migrace, spusť supabase/vse-najednou.sql");
  const without = <T extends object, K extends keyof T>(all: T[], ...keys: K[]) =>
    all.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>);
  const withUses = without(rows, "list_id", "price");
  const second = await supabase.from("list_items").upsert(withUses, options);
  if (second.error?.code !== "PGRST204") return check(second);
  check(await supabase.from("list_items").upsert(without(withUses, "uses"), options));
}

/**
 * Dá otevřeným zařízením vědět, že si mají seznam načíst znovu. Posílá server, aby zpráva
 * odešla po každé změně bez ohledu na to, na které stránce vznikla. Data v ní nejsou.
 */
export async function announce(channel: string | null) {
  if (!channel || !supabaseConfig) return;
  await fetch(`${supabaseConfig.url}/realtime/v1/api/broadcast`, {
    method: "POST", headers: { apikey: supabaseConfig.key, "Content-Type": "application/json" }, signal: AbortSignal.timeout(4000),
    body: JSON.stringify({ messages: [{ topic: liveTopic(channel), event: LIVE_EVENT, payload: {} }] }),
  }).then((r) => {
    if (!r.ok) console.error("Realtime zprávu nepřijal:", r.status);
  }, () => {});
}

/** Kanál a odkaz ke sdílení hlavního seznamu. null = migrace sdílení ještě neproběhla. */
export async function loadSharing(supabase: Database, userId: string): Promise<{ channel: string; token: string | null } | null> {
  const read = () => supabase.from("list_sync").select("channel, share_token").eq("owner_id", userId).maybeSingle();
  let row = await read();
  if (row.error) return null;
  if (!row.data) {
    await supabase.from("list_sync").upsert({ owner_id: userId }, { onConflict: "owner_id", ignoreDuplicates: true });
    row = await read();
  }
  return row.data && { channel: row.data.channel, token: row.data.share_token };
}

/** Vymění kanál, takže kdo o přístup přišel, o změnách už neuslyší. Starému kanálu ještě řekne, ať se zeptá znovu. */
export async function rotateChannel(supabase: Database, userId: string, token?: string | null) {
  const before = await loadSharing(supabase, userId);
  check(await supabase.from("list_sync").upsert({ owner_id: userId, channel: randomUUID(), share_token: token === undefined ? before?.token ?? null : token }));
  await announce(before?.channel ?? null);
}

export async function syncOwn({ supabase, userId }: Pick<Session, "supabase" | "userId">, { save, remove }: Changes): Promise<Reply> {
  if (remove.length) check(await supabase.from("list_items").delete().eq("user_id", userId).in("id", remove));
  if (save.length) {
    // Seznam mohl mezitím smazat jiný telefon. Věci z něj neztratíme, přejdou na hlavní.
    const known = save.some((i) => i.listId) ? new Set((await loadLists({ supabase, userId }))?.map((l) => l.id)) : null;
    await upsertItems(supabase, userId, known ? save.map((i) => (i.listId && !known.has(i.listId) ? { ...i, listId: null } : i)) : save);
  }
  const [items, sharing, lists] = await Promise.all([
    supabase.from("list_items").select("*").eq("user_id", userId).order("created_at").order("id"),
    loadSharing(supabase, userId),
    loadLists({ supabase, userId }),
  ]);
  check(items);
  return { items: readItems(items.data), channel: sharing?.channel ?? null, lists };
}

async function syncByFunction(call: PromiseLike<{ data: unknown; error: { code?: string } | null }>): Promise<Reply | null> {
  const result = await call;
  check(result);
  if (result.data === null) return null;
  const { items, channel } = z.object({ items: z.unknown(), channel: z.uuid().nullable() }).parse(result.data);
  return { items: readItems(items), channel, lists: null };
}
/** null = přizvání skončilo. */
export const syncMember = ({ supabase }: Pick<Session, "supabase">, membership: string, { save, remove }: Changes) =>
  syncByFunction(supabase.rpc("member_list_sync", { membership, save, remove }));

/** null = odkaz neplatí. */
export const syncShared = (supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, token: string, { save, remove }: Changes) =>
  syncByFunction(supabase.rpc("shared_list_sync", { token, save, remove }));
