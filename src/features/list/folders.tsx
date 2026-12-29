"use client";

import { Plus, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SharedLink } from "@/components/shared-link";
import { useMemberships } from "@/components/use-memberships";
import { useUserData } from "@/components/user-data";
import { cn } from "@/lib/utils";
import { ListsDialog, useOpenList } from "./list-switcher";

const folder = "relative mt-2.5 flex h-22 w-38 flex-col justify-between rounded-2xl rounded-tl-none px-3.5 py-2.5 text-left before:absolute before:-top-2.5 before:left-0 before:h-3 before:w-16 before:rounded-t-lg before:bg-inherit";

/** Všechny seznamy jako složky: vlastní, sdílené se mnou a založení nové. `shared` je id otevřeného cizího seznamu. */
export function Folders({ shared }: { shared?: string }) {
  const t = useTranslations("lists");
  const main = useTranslations("list")("title");
  const people = useTranslations("people");
  const { lists } = useUserData();
  const { joined } = useMemberships();
  const open = useOpenList();
  const [creating, setCreating] = useState(false);
  const active = useRef<HTMLLIElement>(null);
  const activeId = shared ?? lists.active?.id ?? null;
  useEffect(() => {
    // Otevřená složka má být vidět i na konci dlouhé řady. Stránkou při tom nehýbeme.
    const item = active.current;
    const row = item?.parentElement;
    if (item && row) row.scrollLeft = item.offsetLeft - (row.clientWidth - item.clientWidth) / 2;
  }, [activeId]);
  if (!lists.available && joined.length === 0) return null;

  const own = [{ id: null as string | null, name: main }, ...lists.others];
  const look = (on: boolean) => cn(folder, on ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent");
  const body = (name: string, note: ReactNode, on: boolean) => (
    <>
      <strong className="line-clamp-2 leading-tight break-words">{name}</strong>
      <span className={cn("flex min-w-0 items-center gap-1 text-sm", !on && "text-muted-foreground")}>{note}</span>
    </>
  );
  return (
    <nav aria-label={t("title")}>
      <ul className="relative -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0 [scrollbar-width:none] *:shrink-0">
        {own.map((l) => {
          const on = activeId === l.id;
          const count = lists.items.filter((i) => i.listId === l.id && !i.done).length;
          return (
            <li key={l.id ?? "hlavni"} ref={on ? active : undefined}>
              <button type="button" aria-current={on ? "page" : undefined} onClick={() => open(l.id)} className={look(on)}>{body(l.name, t("waiting", { count }), on)}</button>
            </li>
          );
        })}
        {joined.map((m) => {
          const on = activeId === m.id;
          return (
            <li key={m.id} ref={on ? active : undefined}>
              <SharedLink id={m.id} current={on} className={look(on)}>{body(m.name ?? main, <><Users className="size-4 shrink-0" aria-hidden /><span className="truncate">{people("from", { owner: m.owner })}</span></>, on)}</SharedLink>
            </li>
          );
        })}
        {lists.available && !lists.full && (
          <li>
            <button type="button" onClick={() => setCreating(true)} className="mt-2.5 flex h-22 w-30 flex-col items-center justify-center gap-1 rounded-2xl text-center leading-tight font-semibold text-primary outline-2 -outline-offset-2 outline-input outline-dashed hover:bg-accent"><Plus className="size-6" strokeWidth={2.75} aria-hidden />{t("new")}</button>
          </li>
        )}
      </ul>
      {creating && <ListsDialog create onClose={() => setCreating(false)} />}
    </nav>
  );
}
