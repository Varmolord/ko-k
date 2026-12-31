import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PantryView } from "@/features/pantry/pantry-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("pantry"))("title") };
}

/** Čtení fotky může trvat déle než výchozí limit. */
export const maxDuration = 60;

export default function Page() {
  return <PantryView />;
}
