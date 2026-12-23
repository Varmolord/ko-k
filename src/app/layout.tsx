import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import "@fontsource-variable/sofia-sans/wght.css";
import "@fontsource-variable/sofia-sans-extra-condensed/wght.css";
import "./globals.css";
import { AccountGate, AccountUnavailable } from "@/components/layout/account-gate";
import { AppShell } from "@/components/layout/app-shell";
import { SampleStateProvider } from "@/components/sample-state";
import { UserDataProvider } from "@/components/user-data";
import { THEME_COOKIE, themeSchema } from "@/i18n/config";
import { loadAccount } from "@/lib/account";
import { todayInPrague } from "@/lib/dates";
import { supabaseConfig } from "@/lib/supabase/config";
import { getSession } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  return { title: { default: t("name"), template: `%s | ${t("name")}` }, description: t("description") };
}

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e8eff1" },
    { media: "(prefers-color-scheme: dark)", color: "#0f2229" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const theme = themeSchema.catch("system").parse((await cookies()).get(THEME_COOKIE)?.value);
  const session = await getSession();
  const account = session && (await loadAccount(session));
  const loaded = account?.status === "ok" ? account : null;
  return (
    <html lang={locale} data-theme={theme}>
      <body>
        <NextIntlClientProvider>
          <SampleStateProvider today={todayInPrague()}>
            <UserDataProvider key={loaded?.userId ?? "guest"} account={loaded} accountsEnabled={supabaseConfig !== null}>
              <AppShell>
                {account?.status === "unavailable" ? <AccountUnavailable /> : <AccountGate>{children}</AccountGate>}
              </AppShell>
            </UserDataProvider>
          </SampleStateProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
