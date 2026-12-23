import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AccountsDisabled, SignUpForm } from "@/features/account/auth-forms";
import { enabledProviders, supabaseConfig } from "@/lib/supabase/config";
import { getSession } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("account"))("signUp") };
}

export default async function Page() {
  if (!supabaseConfig) return <AccountsDisabled />;
  if (await getSession()) redirect("/profil");
  return <SignUpForm providers={enabledProviders} />;
}
