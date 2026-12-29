import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RecipesView } from "@/features/recipes/recipes-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("recipes"))("title") };
}

/** Načtení cizí stránky a AI můžou trvat déle než výchozí limit. */
export const maxDuration = 60;

export default function Page() {
  return <RecipesView />;
}
