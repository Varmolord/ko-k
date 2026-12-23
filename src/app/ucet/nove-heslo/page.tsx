import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AccountsDisabled, NewPasswordForm } from "@/features/account/auth-forms";
import { supabaseConfig } from "@/lib/supabase/config";
import { getSession } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("account"))("newPassword") };
}

export default async function Page() {
  if (!supabaseConfig) return <AccountsDisabled />;
  if (!(await getSession())) redirect("/ucet/obnova");
  return <NewPasswordForm />;
}
