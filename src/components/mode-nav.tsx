import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Option = { key: string; href: string; icon: LucideIcon; title: string; hint: string };

/** Dvě velké volby nahoře na stránce. */
export function ModeNav({ label, current, options }: { label: string; current: string; options: Option[] }) {
  return (
    <nav aria-label={label}>
      <ul className="grid grid-cols-2 gap-1 rounded-xl bg-card p-1.5 sm:max-w-2xl">
        {options.map(({ key, href, icon: Icon, title, hint }) => (
          <li key={key}>
            <Link
              href={href}
              aria-current={current === key ? "true" : undefined}
              className={cn(
                "flex h-full min-h-13 items-center gap-3 rounded-[22px] px-4 py-2.5",
                current === key ? "bg-primary text-primary-foreground" : "hover:bg-accent",
              )}
            >
              <Icon className="size-6 shrink-0" aria-hidden />
              <span>
                <span className="block leading-tight font-bold">{title}</span>
                <span className="mt-0.5 hidden text-[0.9375rem] sm:block">{hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
