import { useTranslations } from "next-intl";
import type { ListItem } from "@/lib/schemas";

export function useItemName() {
  const t = useTranslations("samples");
  return (item: Pick<ListItem, "name">) => ("text" in item.name ? item.name.text : t(item.name.sample));
}
