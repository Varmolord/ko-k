import { z } from "zod";
import { deviceRecord } from "./device-store";
import { listTransport, sharedKeySchema, sharedRef } from "./list-api";
import { emptyOutbox, isEmpty, type ListState } from "./list-sync";
import { activeList } from "./active-list";
import { purchaseHistory } from "./purchase-history";
import { purchaseLog } from "./purchase-log";
import { pantryBook } from "./pantry-book";
import { recipeBook } from "./recipe-book";
import { listItemSchema, userListSchema, walletItemSchema } from "./schemas";

const outboxSchema = z.object({ save: z.array(listItemSchema), remove: z.array(z.uuid()) });

/** Kopie účtu pro použití bez internetu: seznam, peněženka a neodeslané změny. Alergie ani profil v ní nejsou. */
const accountCopy = z.object({
  userId: z.uuid(), savedAt: z.iso.datetime(), items: z.array(listItemSchema), outbox: outboxSchema, wallet: z.array(walletItemSchema),
  lists: z.array(userListSchema).nullable().default(null),
});
export type AccountCopy = z.infer<typeof accountCopy>;
const accountRecord = deviceRecord("kosik.offline.v1", accountCopy);
/** Po odhlášení už stránka před odchodem nesmí kopii zapsat znovu. */
let closed = false;
export const offlineAccount = {
  read: accountRecord.read,
  write: (copy: AccountCopy) => (closed ? Promise.resolve(false) : accountRecord.write(copy)),
};

const sharedList = z.object({ token: sharedKeySchema, name: z.string().nullable().default(null), items: z.array(listItemSchema), outbox: outboxSchema });
export type SharedList = z.infer<typeof sharedList>;
const sharedRecord = deviceRecord("kosik.shared.v1", z.array(sharedList));
const MAX_SHARED = 10;

/** Seznamy, které s uživatelem někdo sdílí. */
export const sharedLists = {
  storageKey: sharedRecord.storageKey,
  read: async (): Promise<SharedList[]> => (await sharedRecord.read()) ?? [],
  /** Poslední otevřený je první. */
  async save(token: string, state: Pick<ListState, "items" | "outbox">, name?: string | null) {
    const all = await sharedLists.read();
    const others = all.filter((l) => l.token !== token);
    await sharedRecord.write([{ token, name: name ?? all.find((l) => l.token === token)?.name ?? null, items: state.items, outbox: state.outbox }, ...others].slice(0, MAX_SHARED));
  },
  async remove(token: string) {
    const rest = (await sharedLists.read()).filter((l) => l.token !== token);
    await sharedRecord.write(rest.length ? rest : null);
  },
  /** Doručí změny udělané bez internetu, i když uživatel sdílený seznam znovu neotevře. */
  async flush() {
    for (const list of await sharedLists.read()) {
      if (isEmpty(list.outbox)) continue;
      const reply = await listTransport(sharedRef(list.token))(list.outbox).catch(() => null);
      if (reply?.ok) await sharedLists.save(list.token, { items: reply.items, outbox: emptyOutbox });
      else if (reply?.gone) await sharedLists.remove(list.token);
    }
  },
};

/** Při odhlášení nesmí v zařízení zůstat nic z účtu. */
export async function clearDevice() {
  closed = true;
  activeList.set(null);
  await Promise.all([accountRecord.write(null), sharedRecord.write(null), purchaseHistory.clear(), purchaseLog.clear(), recipeBook.clear(), pantryBook.clear()]);
}
