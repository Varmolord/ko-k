import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import cs from "../../messages/cs.json";
import en from "../../messages/en.json";
import { defaultLocale, LOCALE_COOKIE, localeSchema } from "./config";

const messages = { cs, en };

export default getRequestConfig(async () => {
  const cookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  // Offline kopii stahuje service worker bez cookies, jazyk proto posílá v hlavičce.
  const locale = localeSchema.catch(defaultLocale).parse(cookie ?? (await headers()).get("x-kosik-locale"));
  return { locale, messages: messages[locale], timeZone: "Europe/Prague" };
});
