import { after, NextResponse, type NextRequest } from "next/server";
import { syncRequestSchema } from "@/lib/list-api";
import { announce, syncOwn, syncShared } from "@/lib/list-server";
import { withinRate } from "@/lib/rate-limit";
import { createClient, getSession } from "@/lib/supabase/server";

const MAX_BYTES = 1_500_000;

/** Tělo požadavku nejvýš do limitu. Délka v hlavičce nemusí být pravda ani tam být. */
async function readJson(request: NextRequest): Promise<{ json: unknown } | "tooLarge"> {
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return "tooLarge";
    text += decoder.decode(chunk, { stream: true });
  }
  try {
    return { json: JSON.parse(text + decoder.decode()) };
  } catch {
    return { json: null };
  }
}

const reply = (status: number, body: unknown = {}) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Uloží změny seznamu a vrátí jeho aktuální stav. Volá ho i offline stránka, proto to není server action. */
export async function POST(request: NextRequest) {
  // Cizí web nesmí zapisovat jménem přihlášeného.
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) return reply(403);
  if (!(await withinRate("list", 240))) return reply(429);
  const body = await readJson(request);
  if (body === "tooLarge") return reply(413);
  const parsed = syncRequestSchema.safeParse(body.json);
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
    console.error("Seznam nejde uložit:", error instanceof Error ? error.name === "ZodError" ? "nečekaná odpověď" : error.message.slice(0, 200) : "");
    return reply(503);
  }
}

/** Ověření spojení pro offline stránku. */
export function GET() {
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
