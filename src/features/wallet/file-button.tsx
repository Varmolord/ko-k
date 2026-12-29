"use client";

import type { ReactNode } from "react";

/** Velké tlačítko s výběrem souboru. Na telefonu nabídne foťák i galerii. */
export function FileButton({ icon, title, hint, disabled, onFile }: { icon: ReactNode; title: string; hint: string; disabled?: boolean; onFile: (file: File) => void }) {
  return (
    <label className={`${choiceClass} relative cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ring has-disabled:opacity-60`}>
      <input
        type="file" accept="image/*" disabled={disabled} className="absolute inset-0 size-full cursor-pointer opacity-0"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
      <ChoiceBody icon={icon} title={title} hint={hint} />
    </label>
  );
}

export const choiceClass = "flex min-h-16 w-full items-center gap-4 rounded-lg border-2 border-border bg-card px-4 py-3 text-left hover:border-primary";

export function ChoiceBody({ icon, title, hint }: { icon: ReactNode; title: string; hint: string }) {
  return (
    <>
      <span aria-hidden className="text-primary [&_svg]:size-7">{icon}</span>
      <span className="grid"><strong className="text-lg">{title}</strong><span className="text-muted-foreground">{hint}</span></span>
    </>
  );
}
