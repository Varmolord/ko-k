import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { withinRate } from "./rate-limit";

export const apiReply = (status: number, body: unknown = {}) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Tělo požadavku nejvýš do limitu. Délka v hlavičce nemusí být pravda ani tam být. */
async function readJson(request: NextRequest, maxBytes: number): Promise<{ json: unknown } | "tooLarge"> {
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > maxBytes) return "tooLarge";
    text += decoder.decode(chunk, { stream: true });
  }
  try {
    return { json: JSON.parse(text + decoder.decode()) };
  } catch {
    return { json: null };
  }
}

/** Společné kontroly pro zápis přes API: vlastní web, počet dotazů a velikost. */
export async function readApiRequest(request: NextRequest, { rate, limit, maxBytes }: { rate: string; limit: number; maxBytes: number }): Promise<{ json: unknown } | { problem: NextResponse }> {
  // Cizí web nesmí zapisovat jménem přihlášeného.
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) return { problem: apiReply(403) };
  if (!(await withinRate(rate, limit))) return { problem: apiReply(429) };
  const body = await readJson(request, maxBytes);
  return body === "tooLarge" ? { problem: apiReply(413) } : body;
}

/** Do záznamů jen kód nebo druh chyby, nikdy obsah. */
export const describeError = (error: unknown) => (error instanceof Error ? (error.name === "ZodError" ? "nečekaná odpověď" : error.message.slice(0, 200)) : "");
