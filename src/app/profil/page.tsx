import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { ProfileView } from "@/features/profile/profile-view";
import { THEME_COOKIE, themeSchema } from "@/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("profile"))("title") };
}

export default async function Page() {
  const theme = themeSchema.catch("system").parse((await cookies()).get(THEME_COOKIE)?.value);
  return <ProfileView theme={theme} />;
}
