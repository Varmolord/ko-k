import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OfflineView } from "@/features/offline/offline-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("offline"))("title"), robots: { index: false } };
}

/** Service worker si ji ukládá bez cookies, takže v ní nikdy nejsou osobní údaje. */
export default function Page() {
  return <OfflineView />;
}
