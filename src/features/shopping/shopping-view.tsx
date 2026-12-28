"use client";

import { CookingPot, Sparkles } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useUserData } from "@/components/user-data";
import type { Craving } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { CravingMode } from "./craving-mode";
import { DishMode } from "./dish-mode";

export function ShoppingView({ mode, craving }: { mode: "dish" | "craving"; craving: Craving | null }) {
  const t = useTranslations("shop");
  const { ready, data: { profile, health } } = useUserData();
  const options = [
    { key: "dish", href: "/nakoupit", icon: CookingPot },
    { key: "craving", href: "/nakoupit?podle=chuti", icon: Sparkles },
  ] as const;

  return (
    <div className="grid gap-8">
      <h1>{t("title")}</h1>
      <nav aria-label={t("modes")}>
        <ul className="grid gap-3 sm:grid-cols-2">
          {options.map(({ key, href, icon: Icon }) => (
            <li key={key}>
              <Link
                href={href}
                aria-current={mode === key ? "true" : undefined}
                className={cn(
                  "flex h-full items-center gap-4 rounded-lg border-2 p-4",
                  mode === key ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent",
                )}
              >
                <Icon className="size-8 shrink-0" aria-hidden />
                <span>
                  <span className="font-label block text-3xl leading-none font-bold">{t(`${key}.tab`)}</span>
                  <span className="mt-1 block">{t(`${key}.tabHint`)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {/* Dokud nejsou načtené alergie, nic nenabízíme. */}
      {ready && (
        <>
          {!profile.onboardedAt && !health && (
            <p className="max-w-prose">
              {t("noProfile")}{" "}
              <Link href="/pruvodce" className="font-semibold text-primary underline underline-offset-4">{t("setUp")}</Link>
            </p>
          )}
          {mode === "dish" ? <DishMode /> : <CravingMode craving={craving} />}
        </>
      )}
    </div>
  );
}
