import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReceiptView } from "@/features/receipt/receipt-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("receipt"))("title") };
}

/** Dlouhá účtenka se čte i půl minuty. */
export const maxDuration = 60;

export default function Page() {
  return <ReceiptView />;
}
