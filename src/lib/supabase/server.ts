import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cookieOptions, supabaseConfig } from "./config";

/** Klient jménem přihlášeného uživatele. Vždy platí RLS, servisní klíč aplikace nepoužívá. */
export async function createClient() {
  if (!supabaseConfig) return null;
  const store = await cookies();
  return createServerClient(supabaseConfig.url, supabaseConfig.key, {
    cookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (items) => {
        try {
          for (const { name, value, options } of items) store.set(name, value, options);
        } catch {
          // Server Component cookies zapisovat nesmí, obnovu relace řeší proxy.ts.
        }
      },
    },
  });
}

/** Klient a ověřená identita, nebo null pro hosta. */
export async function getSession() {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return null;
  return { supabase, userId: data.claims.sub, email: data.claims.email ?? null };
}
