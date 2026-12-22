import { z } from "zod";

export const locales = ["cs", "en"] as const;
export const localeSchema = z.enum(locales);
export type Locale = z.infer<typeof localeSchema>;
export const defaultLocale: Locale = "cs";
export const LOCALE_COOKIE = "kosik_locale";

export const themes = ["system", "light", "dark"] as const;
export const themeSchema = z.enum(themes);
export type Theme = z.infer<typeof themeSchema>;
export const THEME_COOKIE = "kosik_theme";
