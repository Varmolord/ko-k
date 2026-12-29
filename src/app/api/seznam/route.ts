import { after, NextResponse, type NextRequest } from "next/server";
import { apiReply, describeError, readApiRequest } from "@/lib/api-request";
import { syncRequestSchema } from "@/lib/list-api";
import { announce, syncMember, syncOwn, syncShared } from "@/lib/list-server";
import { createClient, getSession } from "@/lib/supabase/server";

/** Uloží změny seznamu a vrátí jeho aktuální stav. Volá ho i offline stránka, proto to není server action. */
export async function POST(request: NextRequest) {
  const body = await readApiRequest(request, { rate: "list", limit: 240, maxBytes: 1_500_000 });
  if ("problem" in body) return body.problem;
  const parsed = syncRequestSchema.safeParse(body.json);
  if (!parsed.success) return apiReply(400);
  const { list, ...changes } = parsed.data;
  const done = (result: Awaited<ReturnType<typeof syncOwn>>) => {
    if (changes.save.length + changes.remove.length) after(() => announce(result.channel));
    return apiReply(200, result);
  };
  try {
    if ("token" in list) {
      const supabase = await createClient();
      const result = supabase && (await syncShared(supabase, list.token, changes));
      return result ? done(result) : apiReply(410);
    }
    const session = await getSession();
    if ("member" in list) {
      const result = session && (await syncMember(session, list.member, changes));
      return result ? done(result) : apiReply(session ? 410 : 401);
    }
    // Změny z offline kopie smí jen do účtu, ve kterém vznikly.
    if (!session || session.userId !== list.user) return apiReply(401);
    return done(await syncOwn(session, changes));
  } catch (error) {
    console.error("Seznam nejde uložit:", describeError(error));
    return apiReply(503);
  }
}

/** Ověření spojení pro offline stránku. */
export function GET() {
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
