import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CompareView } from "@/features/compare/compare-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("compare"))("title") };
}

/** Načtení cizí stránky a AI můžou trvat déle než výchozí limit. */
export const maxDuration = 40;

export default async function Page({ searchParams }: PageProps<"/porovnavac">) {
  const { rezim } = await searchParams;
  return <CompareView mode={rezim === "lepsi" ? "better" : "compare"} />;
}
