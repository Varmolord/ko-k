import "server-only";
import { z } from "zod";
import type { Session } from "./account";
import { check } from "./list-server";
import { MAX_PANTRY, pantryItemSchema, type PantryItem } from "./pantry";
import type { pantryRequestSchema } from "./pantry-book";

/** Vadný řádek vynecháme, nesmí shodit celou spíž. */
const read = (rows: unknown): PantryItem[] => z.array(z.object({ data: z.unknown() })).parse(rows).flatMap((row) => pantryItemSchema.safeParse(row.data).data ?? []);

export async function syncPantry({ supabase, userId }: Pick<Session, "supabase" | "userId">, { clear, save, remove }: Omit<z.infer<typeof pantryRequestSchema>, "user">): Promise<PantryItem[]> {
  const mine = () => supabase.from("pantry").delete().eq("user_id", userId);
  if (clear) check(await mine());
  else if (remove.length) check(await mine().in("id", remove));
  if (save.length) check(await supabase.from("pantry").upsert(save.map((i) => ({ id: i.id, user_id: userId, name: i.name, expires: i.expires, data: i })), { onConflict: "id" }));
  const rows = await supabase.from("pantry").select("data").eq("user_id", userId).order("expires", { ascending: true, nullsFirst: false }).limit(MAX_PANTRY);
  check(rows);
  return read(rows.data);
}
