import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy } from "@/lib/csp";
import { cookieOptions, supabaseConfig } from "@/lib/supabase/config";

const POLICY = "Content-Security-Policy";

/** Nastaví CSP a obnovuje přihlášení. Přístup k datům hlídá RLS, ne tahle vrstva. */
export async function proxy(request: NextRequest) {
  const policy = contentSecurityPolicy(btoa(crypto.randomUUID()), {
    supabaseUrl: supabaseConfig?.url, feeds: Boolean(process.env.PRODUCT_FEEDS?.trim()), dev: process.env.NODE_ENV === "development",
  });
  // Next si jednorázové číslo přečte z hlavičky požadavku a přidá ho ke svým skriptům.
  request.headers.set(POLICY, policy);
  const next = () => {
    const response = NextResponse.next({ request: { headers: request.headers } });
    response.headers.set(POLICY, policy);
    return response;
  };
  let response = next();
  if (!supabaseConfig || !request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return response;

  const supabase = createServerClient(supabaseConfig.url, supabaseConfig.key, {
    cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (items, headers) => {
        for (const { name, value } of items) request.cookies.set(name, value);
        response = next();
        for (const { name, value, options } of items) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|webp|woff2)$).*)"],
};
