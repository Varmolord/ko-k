import { byExpiry, MAX_PANTRY, pantryItemSchema, type PantryItem } from "./pantry";
import { syncedLog, syncedRequest } from "./synced-log";

export const pantryRequestSchema = syncedRequest(pantryItemSchema, MAX_PANTRY);
/** Domácí zásoby. Fungují i bez signálu, třeba ve sklepě. */
export const pantryBook = syncedLog<PantryItem>({
  storageKey: "kosik.spiz.v1", schema: pantryItemSchema, endpoint: "/api/spiz",
  trim: (items) => [...items].sort(byExpiry).slice(0, MAX_PANTRY),
});
