import { Home, ListChecks, Scale, ShoppingBasket, UserRound, Wallet } from "lucide-react";

export const navItems = [
  { href: "/", key: "home", icon: Home },
  { href: "/nakoupit", key: "shop", icon: ShoppingBasket },
  { href: "/seznam", key: "list", icon: ListChecks },
  { href: "/porovnavac", key: "compare", icon: Scale },
  { href: "/penezenka", key: "wallet", icon: Wallet },
  { href: "/profil", key: "profile", icon: UserRound },
] as const;
