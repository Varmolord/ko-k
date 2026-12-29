import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { ProductsView } from "@/features/products/products-view";
import { catalog } from "@/lib/catalog";
import { categorySchema } from "@/lib/schemas";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("product.catalog"))("title") };
}

const query = z.object({ q: z.string().max(80).catch(""), oddeleni: categorySchema.nullable().catch(null) });

export default async function Page({ searchParams }: PageProps<"/produkty">) {
  const { q, oddeleni } = query.parse(await searchParams);
  // Druhy jsou v datech jen česky.
  const kinds = oddeleni && (await getLocale()) === "cs" ? (catalog()?.kinds() ?? []).filter((k) => k.category === oddeleni && k.count >= 5) : [];
  return <ProductsView key={`${oddeleni} ${q}`} query={q} department={oddeleni} kinds={kinds} />;
}
