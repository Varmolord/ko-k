import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ListView } from "@/features/list/list-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("list"))("title") };
}

export default function Page() {
  return <ListView />;
}
