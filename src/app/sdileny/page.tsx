import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SharedView } from "@/features/list/shared-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("list"))("shared"), robots: { index: false } };
}

export default function Page() {
  return <SharedView />;
}
