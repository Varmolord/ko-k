import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { safePath } from "@/lib/safe-path";
import { SIGNUP_COOKIE } from "@/lib/signup-cookie";
import { createClient } from "@/lib/supabase/server";

const otpType = z.enum(["email", "signup", "recovery"]);

/** Cíl odkazů z e-mailů a návratu od Googlu a Applu. */
export async function GET(request: NextRequest) {
  const { searchParams: params } = request.nextUrl;
  const go = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.nextUrl));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
  const supabase = await createClient();
  if (!supabase) return go("/ucet/prihlaseni");

  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = otpType.safeParse(params.get("type")).data;
  let next = safePath(params.get("next"));

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return go("/ucet/prihlaseni?stav=odkaz");
    // Cizí odkaz by jinak přihlásil do cizího účtu a data hosta by se do něj sama převedla. Účet s profilem
    // se na převod ptá, nový necháme jen ověřit a přihlášení je na člověku. Odkazy s "code" hlídá Supabase.
    if (!request.cookies.has(SIGNUP_COOKIE)) {
      const { data, error: unread } = await supabase.from("profiles").select("user_id").maybeSingle();
      if (unread || !data) {
        await supabase.auth.signOut({ scope: "local" });
        return go("/ucet/prihlaseni?stav=odkaz");
      }
    }
    next = type === "recovery" ? "/ucet/nove-heslo" : "/pruvodce";
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return go("/ucet/prihlaseni?stav=odkaz");
  } else {
    return go("/ucet/prihlaseni?stav=odkaz");
  }

  // Kdo už průvodce dokončil, nemusí do něj znovu.
  if (next === "/pruvodce") {
    const { data } = await supabase.from("profiles").select("onboarded_at").maybeSingle();
    if (data?.onboarded_at) next = "/";
  }
  return go(next);
}
