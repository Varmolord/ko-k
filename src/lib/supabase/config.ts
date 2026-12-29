import { z } from "zod";

// Supabase nabízí stejné hodnoty pod dvěma názvy, podle záložky Server nebo Framework.
// Čte je jen server, takže předpona NEXT_PUBLIC_ není potřeba.
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Tajný klíč obchází RLS a tenhle údaj se posílá do prohlížeče, proto ho odmítneme i při omylu v nastavení. */
export function isSecretKey(value: string): boolean {
  if (value.startsWith("sb_secret_")) return true;
  try {
    return JSON.parse(atob(value.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/"))).role === "service_role";
  } catch {
    return false;
  }
}
const secret = key ? isSecretKey(key) : false;
if (secret) console.error("V SUPABASE_PUBLISHABLE_KEY je tajný klíč. Účty zůstanou vypnuté, vlož veřejný (publishable) klíč.");

/** Bez těchto proměnných běží aplikace v režimu hosta a účty jsou vypnuté. */
export const supabaseConfig = url && key && !secret ? { url, key } : null;

/** Přihlášení čte jen server, skript na stránce se k němu nedostane. Místní vývoj běží bez HTTPS. */
export const cookieOptions = { path: "/", sameSite: "lax" as const, httpOnly: true, secure: Boolean(process.env.VERCEL) };

export const providerSchema = z.enum(["google", "apple"]);
export type OAuthProvider = z.infer<typeof providerSchema>;

/** Tlačítka se ukážou jen pro poskytovatele, které máš v Supabase opravdu zapnuté. */
export const enabledProviders: OAuthProvider[] = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "")
  .split(",")
  .flatMap((p) => providerSchema.safeParse(p.trim()).data ?? []);
