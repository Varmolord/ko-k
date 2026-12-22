import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Systémový výběr: na mobilu otevře nativní ovládání. */
export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select
        className={cn("h-11 w-full appearance-none rounded-md border border-input bg-card pr-10 pl-3 text-base", className)}
        {...props}
      />
      <ChevronDown className="pointer-events-none absolute top-3 right-3 size-5" aria-hidden />
    </span>
  );
}
