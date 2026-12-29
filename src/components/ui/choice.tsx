import type { ComponentProps, ReactNode } from "react";

/** Přepínač ve tvaru štítku nad nativním inputem, funguje z klávesnice i se čtečkou. */
export function Choice({ children, ...props }: Omit<ComponentProps<"input">, "className"> & { children: ReactNode }) {
  return (
    <label className="relative inline-flex max-w-full cursor-pointer has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <input className="peer absolute inset-0 size-full cursor-[inherit] opacity-0" {...props} />
      <span className="pointer-events-none inline-flex min-h-11 min-w-0 items-center rounded-full border-2 border-secondary bg-card px-4 font-semibold wrap-anywhere peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-focus-visible:outline-solid">
        {children}
      </span>
    </label>
  );
}

export function ChoiceGroup({ legend, hint, children }: { legend: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{legend}</legend>
      {hint && <p className="-mt-1 mb-2 text-muted-foreground">{hint}</p>}
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}
