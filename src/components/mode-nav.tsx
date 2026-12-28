import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Option = { key: string; href: string; icon: LucideIcon; title: string; hint: string };

/** Dvě velké volby nahoře na stránce. */
export function ModeNav({ label, current, options }: { label: string; current: string; options: Option[] }) {
  return (
    <nav aria-label={label}>
      <ul className="grid gap-3 sm:grid-cols-2">
        {options.map(({ key, href, icon: Icon, title, hint }) => (
          <li key={key}>
            <Link
              href={href}
              aria-current={current === key ? "true" : undefined}
              className={cn(
                "flex h-full items-center gap-4 rounded-lg border-2 p-4",
                current === key ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent",
              )}
            >
              <Icon className="size-8 shrink-0" aria-hidden />
              <span>
                <span className="font-label block text-3xl leading-none font-bold">{title}</span>
                <span className="mt-1 block">{hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
