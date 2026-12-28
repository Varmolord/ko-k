import { z } from "zod";

// Supabase nabízí stejné hodnoty pod dvěma názvy, podle záložky Server nebo Framework.
// Čte je jen server, takže předpona NEXT_PUBLIC_ není potřeba.
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Bez těchto proměnných běží aplikace v režimu hosta a účty jsou vypnuté. */
export const supabaseConfig = url && key ? { url, key } : null;

export const providerSchema = z.enum(["google", "apple"]);
export type OAuthProvider = z.infer<typeof providerSchema>;

/** Tlačítka se ukážou jen pro poskytovatele, které máš v Supabase opravdu zapnuté. */
export const enabledProviders: OAuthProvider[] = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "")
  .split(",")
  .flatMap((p) => providerSchema.safeParse(p.trim()).data ?? []);
