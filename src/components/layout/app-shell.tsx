"use client";

import { UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Art } from "@/components/art";
import { cn } from "@/lib/utils";
import { isActive, navItems } from "./nav-items";

export function Logo() {
  const t = useTranslations("app");
  return (
    <Link href="/" className="inline-flex items-center gap-2 rounded-full font-display text-2xl font-extrabold tracking-tight">
      <Art name="kosik" className="size-9" />
      {t("name")}
    </Link>
  );
}

/** Na mobilu vede k profilu a přihlášení, na počítači je to v bočním panelu. */
export function ProfileLink() {
  const t = useTranslations("nav");
  return (
    <Link href="/profil" aria-label={t("profile")} className="grid size-12 shrink-0 place-items-center rounded-full bg-card text-primary lg:hidden">
      <UserRound className="size-6" aria-hidden />
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const pathname = usePathname();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <a
        href="#obsah"
        className="sr-only z-50 rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("app.skip")}
      </a>

      {/* Počítač: boční panel */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 bg-card px-4 py-7 lg:flex">
        <div className="px-3"><Logo /></div>
        <nav aria-label={t("nav.label")}>
          <ul className="grid gap-1.5">
            {navItems.map((item) => {
              const active = isActive(item, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-12 items-center gap-3 rounded-full px-4 font-semibold",
                      active ? "bg-current-page text-current-page-foreground" : item.key === "add" ? "bg-action text-action-foreground hover:bg-action/90" : "hover:bg-accent",
                    )}
                  >
                    <item.icon className="size-5" strokeWidth={item.key === "add" ? 3 : 2} aria-hidden />
                    {t(item.key === "list" ? "nav.listLong" : `nav.${item.key}`)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      <main
        id="obsah"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl min-w-0 px-4 2xl:max-w-[84rem] pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(8rem+env(safe-area-inset-bottom))] outline-none sm:px-6 lg:px-10 short:pb-20 lg:pt-10 lg:pb-16"
      >
        {children}
      </main>

      {/* Mobil: spodní navigace s přidáváním uprostřed */}
      <nav aria-label={t("nav.label")} className="fixed inset-x-0 bottom-0 z-40 rounded-t-xl bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgb(13_19_48/0.08)] lg:hidden">
        <ul className="mx-auto grid max-w-xl grid-cols-5 px-1 short:max-w-3xl">
          {navItems.slice(0, 5).map((item) => {
            const active = isActive(item, pathname);
            const add = item.key === "add";
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn("flex h-20 flex-col items-center justify-end gap-1 rounded-2xl pb-3 text-[0.8125rem] font-bold -outline-offset-4 short:h-14 short:flex-row short:justify-center short:gap-2 short:pb-0 max-[22rem]:text-xs", active ? "text-primary" : "text-muted-foreground")}
                >
                  <span className={cn("grid place-items-center rounded-full", add ? "-mt-10 size-14 bg-action text-action-foreground ring-6 ring-background short:mt-0 short:size-9 short:ring-0" : "h-8 w-13 short:w-10", active && !add && "bg-secondary")}>
                    <item.icon className={add ? "size-7" : "size-6"} strokeWidth={add ? 2.75 : 2} aria-hidden />
                  </span>
                  {t(`nav.${item.key}`)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
