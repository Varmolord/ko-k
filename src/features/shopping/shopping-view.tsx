"use client";

import { CookingPot, Sparkles } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ModeNav } from "@/components/mode-nav";
import { useUserData } from "@/components/user-data";
import type { Craving } from "@/lib/schemas";
import type { RecipeId } from "@/lib/recipes";
import { CravingMode } from "./craving-mode";
import { DishMode } from "./dish-mode";

export function ShoppingView({ mode, craving, recipe, photo, dish }: { mode: "dish" | "craving"; craving: Craving | null; recipe: string | null; photo: boolean; dish: RecipeId | null }) {
  const t = useTranslations("shop");
  const { ready, data: { profile, health } } = useUserData();
  const options = [
    { key: "dish", href: "/nakoupit", icon: CookingPot },
    { key: "craving", href: "/nakoupit?podle=chuti", icon: Sparkles },
  ] as const;

  return (
    <div className="grid gap-8">
      <h1>{t("title")}</h1>
      <ModeNav label={t("modes")} current={mode} options={options.map((o) => ({ ...o, title: t(`${o.key}.tab`), hint: t(`${o.key}.tabHint`) }))} />
      {/* Dokud nejsou načtené alergie, nic nenabízíme. */}
      {ready && (
        <>
          {!profile.onboardedAt && !health && (
            <p className="max-w-prose">
              {t("noProfile")}{" "}
              <Link href="/pruvodce" className="font-semibold text-primary underline underline-offset-4">{t("setUp")}</Link>
            </p>
          )}
          {mode === "dish" ? <DishMode link={recipe} photoFirst={photo} dish={dish} /> : <CravingMode craving={craving} />}
        </>
      )}
    </div>
  );
}
