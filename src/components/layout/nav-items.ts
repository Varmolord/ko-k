import { Home, ListChecks, Plus, Refrigerator, Scale, UserRound, Wallet } from "lucide-react";

/** `also`: stránky, které patří pod stejnou položku menu. */
export const navItems = [
  { href: "/", key: "home", icon: Home, also: [] },
  { href: "/seznam", key: "list", icon: ListChecks, also: ["/sdileny", "/historie", "/uctenka"] },
  { href: "/pridat", key: "add", icon: Plus, also: ["/nakoupit", "/recepty", "/produkty"] },
  { href: "/porovnavac", key: "compare", icon: Scale, also: [] },
  { href: "/penezenka", key: "wallet", icon: Wallet, also: [] },
  { href: "/spiz", key: "pantry", icon: Refrigerator, also: [] },
  { href: "/profil", key: "profile", icon: UserRound, also: ["/pruvodce"] },
] as const satisfies readonly { href: string; key: string; icon: unknown; also: readonly string[] }[];

export const isActive = (item: { href: string; also: readonly string[] }, pathname: string) =>
  pathname === item.href || item.also.includes(pathname);

/** Části, kam účet bez dokončeného průvodce nepustíme. */
export const guidedSections = ["/", "/seznam", "/pridat", "/produkty", "/porovnavac", "/nakoupit", "/recepty", "/historie", "/uctenka", "/penezenka", "/spiz"];
