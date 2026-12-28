import { after, NextResponse, type NextRequest } from "next/server";
import { syncRequestSchema } from "@/lib/list-api";
import { announce, syncOwn, syncShared } from "@/lib/list-server";
import { withinRate } from "@/lib/rate-limit";
import { createClient, getSession } from "@/lib/supabase/server";

const reply = (status: number, body: unknown = {}) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Uloží změny seznamu a vrátí jeho aktuální stav. Volá ho i offline stránka, proto to není server action. */
export async function POST(request: NextRequest) {
  // Cizí web nesmí zapisovat jménem přihlášeného.
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) return reply(403);
  if (Number(request.headers.get("content-length") ?? 0) > 1_500_000) return reply(413);
  if (!(await withinRate("list", 240))) return reply(429);
  const parsed = syncRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply(400);
  const { list, ...changes } = parsed.data;
  const done = (result: Awaited<ReturnType<typeof syncOwn>>) => {
    if (changes.save.length + changes.remove.length) after(() => announce(result.channel));
    return reply(200, result);
  };
  try {
    if ("token" in list) {
      const supabase = await createClient();
      const result = supabase && (await syncShared(supabase, list.token, changes));
      return result ? done(result) : reply(410);
    }
    const session = await getSession();
    // Změny z offline kopie smí jen do účtu, ve kterém vznikly.
    if (!session || session.userId !== list.user) return reply(401);
    return done(await syncOwn(session, changes));
  } catch (error) {
    console.error("Seznam nejde uložit:", error instanceof Error ? error.message.slice(0, 200) : "");
    return reply(503);
  }
}

/** Ověření spojení pro offline stránku. */
export function GET() {
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
