import "server-only";
import type { NextRequest } from "next/server";
import type { z } from "zod";
import type { Session } from "./account";
import { apiReply, describeError, readApiRequest } from "./api-request";
import { getSession } from "./supabase/server";

type Changes = { user: string; clear: boolean; save: unknown[]; remove: string[] };

/** Společný zápis záznamů ze zařízení do účtu. Vrací, co v něm teď je. */
export const syncedRoute = <C extends Changes>(name: string, schema: z.ZodType<C>, sync: (session: Session, changes: Omit<C, "user">) => Promise<unknown[]>) =>
  async function POST(request: NextRequest) {
    const body = await readApiRequest(request, { rate: name, limit: 60, maxBytes: 3_000_000 });
    if ("problem" in body) return body.problem;
    const parsed = schema.safeParse(body.json);
    if (!parsed.success) return apiReply(400);
    const { user, ...changes } = parsed.data;
    try {
      const session = await getSession();
      if (!session || session.userId !== user) return apiReply(401);
      return apiReply(200, { items: await sync(session, changes) });
    } catch (error) {
      console.error(`${name}: nejde uložit:`, describeError(error));
      return apiReply(503);
    }
  };
