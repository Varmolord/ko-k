"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE, localeSchema, THEME_COOKIE, themeSchema } from "@/i18n/config";

const options = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" as const };

export async function setLocale(value: string) {
  (await cookies()).set(LOCALE_COOKIE, localeSchema.parse(value), options);
}

export async function setTheme(value: string) {
  (await cookies()).set(THEME_COOKIE, themeSchema.parse(value), options);
}
