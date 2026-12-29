"use client";

import { Check, ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import type { UserList } from "@/lib/schemas";
import { cn } from "@/lib/utils";

/** Nadpis seznamu, který zároveň přepíná mezi seznamy. */
export function ListSwitcher() {
  const t = useTranslations("lists");
  const main = useTranslations("list")("title");
  const { lists } = useUserData();
  const [open, setOpen] = useState(false);
  if (!lists.available) return <h1 className="min-w-0">{main}</h1>;
  return (
    <>
      <h1 className="min-w-0">
        <button type="button" onClick={() => setOpen(true)} className="-mx-2 flex min-h-12 max-w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-accent">
          <span className="min-w-0 break-words">{lists.active?.name ?? main}</span>
          <ChevronDown className="mt-1 size-6 shrink-0 text-primary" strokeWidth={2.75} aria-hidden />
          <span className="sr-only">, {t("open")}</span>
        </button>
      </h1>
      {open && <Lists main={main} onClose={() => setOpen(false)} />}
    </>
  );
}

function Lists({ main, onClose }: { main: string; onClose: () => void }) {
  const t = useTranslations("lists");
  const close = useTranslations("comfort")("close");
  const { lists } = useUserData();
  const [name, setName] = useState("");
  const [change, setChange] = useState<{ list: UserList; kind: "rename" | "delete" } | null>(null);
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  const waiting = (id: string | null) => lists.items.filter((i) => i.listId === id && !i.done).length;

  const run = async (action: () => Promise<boolean>, done: () => void) => {
    setState("pending");
    const ok = await action();
    setState(ok ? "idle" : "failed");
    if (ok) done();
  };
  const create = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) void run(() => lists.create(name.trim()), onClose);
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={close} aria-describedby={undefined} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus(); }}>
        <DialogHeader className="pr-14 text-left"><DialogTitle className="text-2xl font-bold">{t("title")}</DialogTitle></DialogHeader>
        <ul className="-mx-2 grid gap-1">
          {[{ id: null, name: main }, ...lists.others].map((list) => {
            const on = (lists.active?.id ?? null) === list.id;
            const own = list.id ? { id: list.id, name: list.name } : null;
            return (
              <li key={list.id ?? "hlavni"}>
                <div className={cn("flex items-center rounded-lg", on && "bg-secondary")}>
                  <button type="button" aria-current={on || undefined} onClick={() => { lists.open(list.id); onClose(); }} className="flex min-h-15 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-accent">
                    <span className="grid size-6 shrink-0 place-items-center text-primary">{on && <Check className="size-6" strokeWidth={3} aria-hidden />}</span>
                    <span className="min-w-0"><strong className="block leading-snug break-words">{list.name}</strong><span className="text-[0.9375rem] text-muted-foreground">{t("waiting", { count: waiting(list.id) })}</span></span>
                  </button>
                  {own && (
                    <>
                      <Button variant="ghost" size="icon" aria-label={t("rename", { name: own.name })} onClick={() => setChange({ list: own, kind: "rename" })}><Pencil aria-hidden /></Button>
                      <Button variant="ghost" size="icon" aria-label={t("delete", { name: own.name })} onClick={() => setChange({ list: own, kind: "delete" })}><Trash2 aria-hidden /></Button>
                    </>
                  )}
                </div>
                {own && change?.list.id === own.id && (change.kind === "rename" ? (
                  <form className="flex gap-2 px-3 py-2" onSubmit={(e) => { e.preventDefault(); const next = change.list.name.trim(); if (next) void run(() => lists.rename({ id: own.id, name: next }), () => setChange(null)); }}>
                    <Input autoFocus aria-label={t("name")} value={change.list.name} maxLength={40} required autoComplete="off" onChange={(e) => setChange({ kind: "rename", list: { ...change.list, name: e.target.value } })} />
                    <Button type="submit" className="h-auto shrink-0" disabled={state === "pending"}>{t("save")}</Button>
                  </form>
                ) : (
                  <div className="grid gap-2 px-3 py-2">
                    <p>{t("deleteText", { count: lists.items.filter((i) => i.listId === own.id).length })}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button autoFocus variant="outline" className="border-destructive text-destructive hover:text-destructive" disabled={state === "pending"} onClick={() => run(() => lists.remove(own.id), () => setChange(null))}>{t("deleteSure")}</Button>
                      <Button variant="ghost" onClick={() => setChange(null)}>{t("keep")}</Button>
                    </div>
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
        {lists.full ? <p>{t("full")}</p> : (
          <form onSubmit={create} className="grid gap-2">
            <label className="grid gap-1 font-semibold">
              {t("new")}
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required placeholder={t("example")} autoComplete="off" className="font-normal" />
            </label>
            <Button type="submit" className="h-13" disabled={state === "pending"}><Plus aria-hidden />{t("create")}</Button>
          </form>
        )}
        <p role="alert" className="font-semibold text-destructive empty:hidden">{state === "failed" && t("failed")}</p>
      </DialogContent>
    </Dialog>
  );
}
