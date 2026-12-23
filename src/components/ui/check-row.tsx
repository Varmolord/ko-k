import type { ComponentProps, ReactNode } from "react";

export function CheckRow({ children, note, ...props }: Omit<ComponentProps<"input">, "type" | "className"> & {
  children: ReactNode;
  note?: string;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
      <input type="checkbox" className="size-6 shrink-0 accent-primary" {...props} />
      <span>
        {children}
        {note && <span className="block text-muted-foreground">{note}</span>}
      </span>
    </label>
  );
}
