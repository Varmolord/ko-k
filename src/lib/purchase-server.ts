import "server-only";
import { z } from "zod";
import type { Session } from "./account";
import { check } from "./list-server";
import { MAX_PURCHASES, type purchaseRequestSchema } from "./purchase-log";
import { purchaseSchema, type Purchase } from "./schemas";

const columns = "id, date:bought_on, list:list_name, store, total, items";

/** Vadný řádek vynecháme, nesmí shodit celou historii. */
const readPurchases = (rows: unknown): Purchase[] => z.array(z.unknown()).parse(rows).flatMap((row) => purchaseSchema.safeParse(row).data ?? []);

export async function syncPurchases({ supabase, userId }: Pick<Session, "supabase" | "userId">, { clear, save, remove }: Omit<z.infer<typeof purchaseRequestSchema>, "user">): Promise<Purchase[]> {
  const mine = () => supabase.from("purchases").delete().eq("user_id", userId);
  // Se smazaným nákupem zmizí i ceny, které z něj byly sdílené. Tabulka může v databázi ještě chybět.
  const shared = () => supabase.from("shared_prices").delete().eq("user_id", userId);
  if (clear) await shared();
  else if (remove.length) await shared().in("purchase_id", remove);
  if (clear) check(await mine());
  else if (remove.length) check(await mine().in("id", remove));
  if (save.length) {
    check(await supabase.from("purchases").upsert(save.map((p) => ({ id: p.id, user_id: userId, bought_on: p.date, list_name: p.list, store: p.store, total: p.total, items: p.items })), { onConflict: "id" }));
  }
  const rows = await supabase.from("purchases").select(columns).eq("user_id", userId).order("bought_on", { ascending: false }).order("created_at", { ascending: false }).limit(MAX_PURCHASES);
  check(rows);
  return readPurchases(rows.data);
}
