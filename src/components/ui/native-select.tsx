import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Systémový výběr: na mobilu otevře nativní ovládání. */
export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select
        className={cn("h-12 w-full appearance-none rounded-full border border-input bg-card pr-11 pl-5 text-base", className)}
        {...props}
      />
      <ChevronDown className="pointer-events-none absolute top-3.5 right-4 size-5" aria-hidden />
    </span>
  );
}
