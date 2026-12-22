import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WalletView } from "@/features/wallet/wallet-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("wallet"))("title") };
}

export default function Page() {
  return <WalletView />;
}
