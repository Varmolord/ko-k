import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { findLink } from "@/lib/find-link";
import { CompareView } from "@/features/compare/compare-view";
import { SharedLink } from "@/features/shopping/shared-link";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("compare"))("title") };
}

/** Načtení cizí stránky a AI můžou trvat déle než výchozí limit. */
export const maxDuration = 40;

export default async function Page({ searchParams }: PageProps<"/porovnavac">) {
  const { rezim, url, text, title, druh } = await searchParams;
  // Parametry url, text a title posílá telefon po ťuknutí na Sdílet, viz manifest.
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
  const shared = findLink(one(url), one(text), one(title));
  // Sdílet jde i recept. Dokud nevíme, co na odkazu je, porovnávač ho nenačítá. druh=produkt už rozhodl uživatel.
  if (shared && druh !== "produkt") return <SharedLink link={shared} />;
  return <CompareView mode={rezim === "lepsi" ? "better" : "compare"} shared={shared} />;
}
