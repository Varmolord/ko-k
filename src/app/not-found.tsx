import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Empty } from "@/components/empty";
import { Button } from "@/components/ui/button";

export default async function NotFound() {
  const t = await getTranslations("common");
  return (
    <Empty level={1} title={t("notFound")} text={t("notFoundText")}>
      <Button asChild><Link href="/">{t("backHome")}</Link></Button>
    </Empty>
  );
}
