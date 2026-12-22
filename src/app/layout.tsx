import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import "@fontsource-variable/sofia-sans/wght.css";
import "@fontsource-variable/sofia-sans-extra-condensed/wght.css";
import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";
import { SampleStateProvider } from "@/components/sample-state";
import { THEME_COOKIE, themeSchema } from "@/i18n/config";
import { todayInPrague } from "@/lib/dates";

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
  return (
    <html lang={locale} data-theme={theme}>
      <body>
        <NextIntlClientProvider>
          <SampleStateProvider today={todayInPrague()}>
            <AppShell>{children}</AppShell>
          </SampleStateProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
