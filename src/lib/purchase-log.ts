import { newestFirst } from "./basket";
import { purchaseSchema } from "./schemas";
import { syncedLog, syncedRequest } from "./synced-log";

export const MAX_PURCHASES = 200;
export const purchaseRequestSchema = syncedRequest(purchaseSchema, MAX_PURCHASES);

/** Historie nákupů. */
export const purchaseLog = syncedLog({
  storageKey: "kosik.nakupy.v1", schema: purchaseSchema, endpoint: "/api/nakupy",
  trim: (items) => newestFirst(items).slice(0, MAX_PURCHASES),
});
