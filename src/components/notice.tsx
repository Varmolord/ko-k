"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

type Notice = { id: number; text: string; action?: { label: string; run: () => void } };

const VISIBLE = 15_000;
let current: Notice | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let count = 0;
const listeners = new Set<() => void>();
const set = (next: Notice | null) => {
  current = next;
  for (const notify of listeners) notify();
};
/** Zmizí až po klidných 15 sekundách, kdy na lištu nikdo nemíří a displej svítí. */
const hideLater = () => {
  clearTimeout(timer);
  timer = setTimeout(() => (document.hidden ? hideLater() : set(null)), VISIBLE);
};

export const notice = {
  /** Zpoždění nechá zavřít okno, ze kterého zpráva vzešla. Čtečka by ji pod ním neohlásila. */
  show(text: string, action?: Notice["action"]) {
    // Stará zpráva zmizí hned, aby Vrátit nevzalo zpátky předchozí krok.
    notice.hide();
    timer = setTimeout(() => {
      set({ id: ++count, text, action });
      hideLater();
    }, 120);
  },
  hide() {
    clearTimeout(timer);
    set(null);
  },
};
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

/** Lišta s poslední změnou a cestou zpátky. `inline` je do okna přes celou obrazovku. */
export function NoticeBar({ inline = false }: { inline?: boolean }) {
  const t = useTranslations("comfort");
  const shown = useSyncExternalStore(subscribe, () => current, () => null);
  const button = useRef<HTMLButtonElement>(null);
  const id = shown?.id;

  useEffect(() => {
    if (!id || inline) return;
    // S tlačítkem, které položku smazalo, zmizelo i místo, kde člověk z klávesnice byl.
    if (document.activeElement === document.body) button.current?.focus({ preventScroll: true });
    // Konec stránky musí jít vysunout nad lištu.
    document.body.style.paddingBottom = "4.5rem";
    return () => {
      document.body.style.paddingBottom = "";
    };
  }, [id, inline]);

  const close = () => {
    notice.hide();
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) document.getElementById("obsah")?.focus({ preventScroll: true });
    });
  };
  return (
    <div className={cn("pointer-events-none", !inline && "fixed inset-x-0 bottom-[calc(6.75rem+env(safe-area-inset-bottom))] z-30 px-4 short:bottom-[calc(4.25rem+env(safe-area-inset-bottom))] lg:bottom-6 lg:left-64")}>
      <div
        onPointerEnter={() => clearTimeout(timer)} onPointerLeave={() => shown && hideLater()}
        onFocus={(e) => e.target.matches(":focus-visible") && clearTimeout(timer)} onBlur={() => shown && hideLater()}
        className={cn("mx-auto max-w-lg", shown && "pointer-events-auto flex min-h-14 items-center gap-1 rounded-[20px] bg-foreground py-1 pr-1.5 pl-5 text-background shadow-lg")}
      >
        <p role="status" className="min-w-0 flex-1 leading-snug font-medium break-words">{shown?.text}</p>
        {shown?.action && (
          <button
            ref={button} type="button" onClick={() => { shown.action!.run(); close(); }}
            className="min-h-11 shrink-0 rounded-full px-3 font-bold underline underline-offset-4 outline-background! focus-visible:-outline-offset-3"
          >
            {shown.action.label}
          </button>
        )}
        {shown && (
          <button type="button" onClick={close} className="grid size-11 shrink-0 place-items-center rounded-full outline-background! focus-visible:-outline-offset-3">
            <X className="size-5" aria-hidden /><span className="sr-only">{t("close")}</span>
          </button>
        )}
      </div>
    </div>
  );
}
