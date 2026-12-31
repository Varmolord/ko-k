import { pantryRequestSchema } from "@/lib/pantry-book";
import { syncPantry } from "@/lib/pantry-server";
import { syncedRoute } from "@/lib/synced-route";

export const POST = syncedRoute("Spíž", pantryRequestSchema, syncPantry);
