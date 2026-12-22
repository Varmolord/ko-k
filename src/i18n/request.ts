import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import cs from "../../messages/cs.json";
import en from "../../messages/en.json";
import { defaultLocale, LOCALE_COOKIE, localeSchema } from "./config";

const messages = { cs, en };

export default getRequestConfig(async () => {
  const cookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = localeSchema.catch(defaultLocale).parse(cookie);
  return { locale, messages: messages[locale], timeZone: "Europe/Prague" };
});
