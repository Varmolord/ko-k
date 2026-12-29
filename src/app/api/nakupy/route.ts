import type { NextRequest } from "next/server";
import { apiReply, describeError, readApiRequest } from "@/lib/api-request";
import { purchaseRequestSchema } from "@/lib/purchase-log";
import { syncPurchases } from "@/lib/purchase-server";
import { getSession } from "@/lib/supabase/server";

/** Uloží nákupy dokončené v tomhle zařízení a vrátí historii účtu. */
export async function POST(request: NextRequest) {
  const body = await readApiRequest(request, { rate: "purchases", limit: 60, maxBytes: 3_000_000 });
  if ("problem" in body) return body.problem;
  const parsed = purchaseRequestSchema.safeParse(body.json);
  if (!parsed.success) return apiReply(400);
  const { user, ...changes } = parsed.data;
  try {
    const session = await getSession();
    if (!session || session.userId !== user) return apiReply(401);
    return apiReply(200, { purchases: await syncPurchases(session, changes) });
  } catch (error) {
    console.error("Historii nákupů nejde uložit:", describeError(error));
    return apiReply(503);
  }
}
