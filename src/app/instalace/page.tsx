import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InstallView } from "@/features/install/install-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("install"))("title") };
}

export default function Page() {
  return <InstallView />;
}
