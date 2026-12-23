import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AccountsDisabled, SignInForm } from "@/features/account/auth-forms";
import { enabledProviders, supabaseConfig } from "@/lib/supabase/config";
import { getSession } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("account"))("signIn") };
}

export default async function Page({ searchParams }: PageProps<"/ucet/prihlaseni">) {
  if (!supabaseConfig) return <AccountsDisabled />;
  if (await getSession()) redirect("/profil");
  const { stav } = await searchParams;
  return <SignInForm providers={enabledProviders} notice={stav === "odkaz" ? "link" : stav === "chyba" ? "oauth" : null} />;
}
