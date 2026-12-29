"use client";

import { Leaf } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useUserData } from "@/components/user-data";
import { adviceFor } from "@/lib/materials";

/** Kdo chce věci bez zbytečné chemie, dostane u kávovaru nebo vařečky radu, na jaký materiál koukat. */
export function MaterialAdvice({ query, compare = false }: { query: string; compare?: boolean }) {
  const t = useTranslations("materials");
  const { data: { profile } } = useUserData();
  const about = profile.goals.includes("nontoxic") ? adviceFor(query) : null;
  if (!about) return null;
  return (
    <div className="flex gap-3 rounded-lg bg-secondary px-4 py-3">
      <Leaf className="mt-0.5 size-5.5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0">
        <p className="font-semibold">{t(`advice.${about}.look`)}</p>
        <p className="text-muted-foreground">{t(`advice.${about}.watch`)}</p>
        {compare && <Link href="/porovnavac" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("compare")}</Link>}
      </div>
    </div>
  );
}
