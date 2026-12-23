import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { GuideView } from "@/features/onboarding/guide-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("guide"))("title") };
}

const stepSchema = z.coerce.number().int().min(1).max(8).catch(1);

export default async function Page({ searchParams }: PageProps<"/pruvodce">) {
  return <GuideView step={stepSchema.parse((await searchParams).krok)} />;
}
