"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

/** Odkaz na sdílený seznam. Na stránce /sdileny mění jen část za mřížkou, které si router Nextu nevšimne. */
export function SharedLink({ id, current, className, onOpen, children }: { id: string; current?: boolean; className?: string; onOpen?: () => void; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <a
      href={`/sdileny#${id}`} aria-current={current ? "page" : undefined} className={className}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && pathname !== "/sdileny") {
          e.preventDefault();
          router.push(`/sdileny#${id}`);
        }
        onOpen?.();
      }}
    >
      {children}
    </a>
  );
}
