import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { RecommendationsView } from "@/features/recommendations/recommendations-view";
import { cravingSchema } from "@/lib/schemas";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("rec"))("title") };
}

const searchSchema = z.object({
  chut: cravingSchema.nullable().catch(null).default(null),
  q: z.string().trim().max(80).catch("").default(""),
});

export default async function Page({ searchParams }: PageProps<"/doporuceni">) {
  const { chut, q } = searchSchema.parse(await searchParams);
  return <RecommendationsView craving={chut} query={q} />;
}
