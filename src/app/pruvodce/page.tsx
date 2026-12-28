import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { GuideView } from "@/features/onboarding/guide-view";
import { flow, sectionIds } from "@/features/onboarding/sections";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("guide"))("title") };
}

const searchSchema = z.object({
  krok: z.coerce.number().int().min(1).max(flow.length).catch(1),
  sekce: z.enum(sectionIds).nullable().catch(null),
});

export default async function Page({ searchParams }: PageProps<"/pruvodce">) {
  const { krok, sekce } = searchSchema.parse(await searchParams);
  // Se sekcí jde o úpravu jedné věci z profilu, bez ní o první nastavení.
  return sekce ? <GuideView section={sekce} step={null} /> : <GuideView section={flow[krok - 1]!} step={krok} />;
}
