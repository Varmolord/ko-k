"use client";

import { FlaskConical } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { navItems } from "./nav-items";

function Logo() {
  const t = useTranslations("app");
  return (
    <Link href="/" className="inline-flex rounded-sm">
      <span className="font-label -rotate-2 rounded-sm bg-paper-sale px-3 pt-1 pb-0.5 text-3xl font-extrabold text-paper-ink">
        {t("name")}
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const pathname = usePathname();
  const profile = navItems[5];

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <a
        href="#obsah"
        className="sr-only z-50 rounded-md bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("app.skip")}
      </a>

      {/* Počítač: boční panel */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r bg-card px-4 py-6 lg:flex">
        <div className="px-2">
          <Logo />
        </div>
        <nav aria-label={t("nav.label")}>
          <ul className="grid gap-1">
            {navItems.map(({ href, key, icon: Icon }) => {
              const active = pathname === href;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-12 items-center gap-3 rounded-md px-3 font-semibold",
                      active ? "bg-primary text-primary-foreground" : "hover:bg-accent",
                    )}
                  >
                    <Icon className="size-5" aria-hidden />
                    {t(key === "list" ? "nav.listLong" : `nav.${key}`)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="flex items-center justify-between px-4 pt-3 lg:hidden">
          <Logo />
          <Link
            href={profile.href}
            aria-label={t("nav.profile")}
            aria-current={pathname === profile.href ? "page" : undefined}
            className={cn(
              "grid size-11 place-items-center rounded-full",
              pathname === profile.href ? "bg-primary text-primary-foreground" : "bg-secondary",
            )}
          >
            <profile.icon className="size-5" aria-hidden />
          </Link>
        </header>

        <main
          id="obsah"
          tabIndex={-1}
          className="mx-auto max-w-5xl px-4 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] outline-none lg:px-10 lg:pt-8 lg:pb-16"
        >
          {(pathname === "/porovnavac" || pathname === "/penezenka") && (
            <p className="mb-7 flex items-start gap-2 text-sm text-muted-foreground lg:mb-10">
              <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t("app.sample")}
            </p>
          )}
          {children}
        </main>
      </div>

      {/* Mobil: spodní navigace, profil je v hlavičce */}
      <nav
        aria-label={t("nav.label")}
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {navItems.slice(0, 5).map(({ href, key, icon: Icon }) => {
            const active = pathname === href;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-1 text-[0.8125rem] font-semibold -outline-offset-4",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <span className={cn("rounded-full px-4 py-0.5", active && "bg-primary text-primary-foreground")}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {t(`nav.${key}`)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
