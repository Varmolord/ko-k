import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { ShoppingView } from "@/features/shopping/shopping-view";
import { cravingSchema } from "@/lib/schemas";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shop"))("title") };
}

/** AI může odpovídat déle než výchozí limit. */
export const maxDuration = 40;

const searchSchema = z.object({
  podle: z.enum(["jidla", "chuti"]).catch("jidla"),
  chut: cravingSchema.nullable().catch(null),
});

export default async function Page({ searchParams }: PageProps<"/nakoupit">) {
  const { podle, chut } = searchSchema.parse(await searchParams);
  return <ShoppingView key={podle} mode={podle === "chuti" ? "craving" : "dish"} craving={chut} />;
}
