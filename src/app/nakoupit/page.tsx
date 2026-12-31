import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { ShoppingView } from "@/features/shopping/shopping-view";
import { findLink } from "@/lib/find-link";
import { recipeIds, type RecipeId } from "@/lib/recipes";
import { cravingSchema } from "@/lib/schemas";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shop"))("title") };
}

/** Načtení receptu a po něm AI můžou trvat déle než výchozí limit. */
export const maxDuration = 60;

const searchSchema = z.object({
  podle: z.enum(["jidla", "chuti"]).catch("jidla"),
  chut: cravingSchema.nullable().catch(null),
  /** Odkaz na recept, který se rovnou načte. */
  recept: z.string().max(2000).nullable().catch(null),
  /** Vestavěné jídlo, které se rovnou otevře. */
  jidlo: z.enum(recipeIds as [RecipeId, ...RecipeId[]]).nullable().catch(null),
  /** foto=1 nabídne fotku jako první. */
  foto: z.literal("1").nullable().catch(null),
});

export default async function Page({ searchParams }: PageProps<"/nakoupit">) {
  const { podle, chut, recept, foto, jidlo } = searchSchema.parse(await searchParams);
  return <ShoppingView key={`${podle} ${recept ?? ""} ${jidlo ?? ""}`} mode={podle === "chuti" ? "craving" : "dish"} craving={chut} recipe={findLink(recept)} dish={jidlo} photo={foto === "1"} />;
}
