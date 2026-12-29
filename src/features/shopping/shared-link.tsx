"use client";

import { CookingPot, Scale } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { sortLink, type LinkKind } from "@/app/nakoupit/actions";
import { ChoiceBody, choiceClass } from "@/features/wallet/file-button";

/** Odkaz poslaný přes Sdílet: recept otevře suroviny, produkt porovnávač. Když to nejde poznat, zeptá se. */
export function SharedLink({ link }: { link: string }) {
  const t = useTranslations("recipe.shared");
  const router = useRouter();
  const [unknown, setUnknown] = useState(false);
  const to: Record<Exclude<LinkKind, "unknown">, string> = {
    recipe: `/nakoupit?recept=${encodeURIComponent(link)}`,
    product: `/porovnavac?druh=produkt&url=${encodeURIComponent(link)}`,
  };

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void sortLink(link).catch((): LinkKind => "unknown").then((kind) => (kind === "unknown" ? setUnknown(true) : router.replace(to[kind])));
  });

  if (!unknown) return <h1 role="status">{t("pending")}</h1>;
  return (
    <div className="grid max-w-2xl gap-5">
      <h1>{t("title")}</h1>
      <p className="break-all text-muted-foreground">{new URL(link).hostname.replace(/^www\./, "")}</p>
      <div className="grid gap-3">
        <Link href={to.recipe} replace className={choiceClass}><ChoiceBody icon={<CookingPot />} title={t("recipe")} hint={t("recipeHint")} /></Link>
        <Link href={to.product} replace className={choiceClass}><ChoiceBody icon={<Scale />} title={t("product")} hint={t("productHint")} /></Link>
      </div>
    </div>
  );
}
