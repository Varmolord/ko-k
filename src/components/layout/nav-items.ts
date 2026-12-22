import { Home, ListChecks, Scale, Sparkles, UserRound, Wallet } from "lucide-react";

export const navItems = [
  { href: "/", key: "home", icon: Home },
  { href: "/doporuceni", key: "recommendations", icon: Sparkles },
  { href: "/porovnavac", key: "compare", icon: Scale },
  { href: "/seznam", key: "list", icon: ListChecks },
  { href: "/penezenka", key: "wallet", icon: Wallet },
  { href: "/profil", key: "profile", icon: UserRound },
] as const;
