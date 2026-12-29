import { purchaseRequestSchema } from "@/lib/purchase-log";
import { syncPurchases } from "@/lib/purchase-server";
import { syncedRoute } from "@/lib/synced-route";

export const POST = syncedRoute("Historie nákupů", purchaseRequestSchema, syncPurchases);
