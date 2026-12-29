"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { AiProblem } from "@/lib/ai";

export type Problem = AiProblem | "notFood";

export function AiNotice({ kind }: { kind: "dish" | "craving" }) {
  const t = useTranslations("shop");
  const recipe = useTranslations("recipe");
  return (
    <p className="max-w-prose text-muted-foreground">
      {kind === "dish" ? recipe("aiNotice") : t("craving.aiNotice")} <Link href="/soukromi" className="underline underline-offset-4">{t("aiPrivacy")}</Link>
    </p>
  );
}

export function AiProblemMessage({ problem, kind }: { problem: Problem; kind: "dish" | "craving" }) {
  const t = useTranslations("shop.problem");
  return (
    <div className="max-w-prose rounded-md border-2 border-input bg-card px-4 py-3">
      <p className="font-semibold">{t(problem)}</p>
      <p>{t(`${kind}Hint`)}</p>
    </div>
  );
}
