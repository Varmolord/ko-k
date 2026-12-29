import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AddView } from "@/features/add/add-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("add"))("title") };
}

export default async function Page({ searchParams }: PageProps<"/pridat">) {
  return <AddView scan={(await searchParams).sken === "1"} />;
}
