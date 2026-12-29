"use client";

import { Search, UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { findPeople, inviteToList, removePerson, type Person } from "@/app/ucet/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const isEmail = (text: string) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(text);

/** Pozvat na seznam člověka, který aplikaci používá: podle e-mailu, nebo podle jména, když to má zapnuté. */
export function People({ listId, people, onChange }: { listId: string | null; people: Person[]; onChange: () => Promise<void> }) {
  const t = useTranslations("people");
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ query: string; people: { id: string; name: string }[] } | null>(null);
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  const [sent, setSent] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const query = text.trim();
  const byName = query.length >= 3 && !query.includes("@");

  useEffect(() => {
    if (!byName) return;
    let active = true;
    const timer = setTimeout(() => {
      findPeople(query).then((result) => active && setFound({ query, people: result }), () => {});
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, byName]);

  const run = async (action: () => Promise<{ ok: boolean }>, done?: () => void) => {
    setState("pending");
    setSent(null);
    const { ok } = await action().catch(() => ({ ok: false }));
    if (ok) {
      done?.();
      await onChange();
    }
    setState(ok ? "idle" : "failed");
  };
  const invite = (to: { email: string } | { person: string }, label: string) =>
    run(() => inviteToList({ listId, to }), () => {
      setSent(label);
      setText("");
      setFound(null);
    });
  const row = "flex min-h-14 items-center gap-3 rounded-lg px-3";
  return (
    <section className="grid w-full gap-3">
      <h3 className="text-lg">{t("title")}</h3>
      <form
        className="grid gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (isEmail(query)) void invite({ email: query }, query);
        }}
      >
        <label htmlFor="komu" className="font-semibold">{t("search")}</label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input id="komu" type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={254} autoComplete="off" autoCapitalize="none" className="pl-12" />
        </div>
        {isEmail(query) && <Button type="submit" className="mt-2 h-auto min-h-12 py-2 whitespace-normal" disabled={state === "pending"}><UserPlus aria-hidden /><span className="min-w-0 break-all">{t("inviteEmail", { email: query })}</span></Button>}
      </form>
      <div role="status" className="grid gap-1 empty:hidden">
        {byName && found?.query === query && (found.people.length ? (
          <ul>
            {found.people.map((p) => (
              <li key={p.id} className={row}>
                <strong className="min-w-0 flex-1 break-words">{p.name}</strong>
                <Button size="sm" className="min-h-11" disabled={state === "pending"} aria-label={t("inviteName", { name: p.name })} onClick={() => invite({ person: p.id }, p.name)}><UserPlus aria-hidden />{t("invite1")}</Button>
              </li>
            ))}
          </ul>
        ) : <p>{t("nobody")}</p>)}
        {sent && <p className="font-semibold">{t("sent", { name: sent })}</p>}
      </div>
      {people.length > 0 && (
        <ul className="rounded-lg bg-secondary/60 py-1">
          {people.map((p) => (
            <li key={p.id} className={row}>
              <span className="min-w-0 flex-1 py-2"><strong className="block leading-snug break-all">{p.label}</strong><span className="text-[0.9375rem] text-muted-foreground">{t(p.accepted ? "accepted" : "waiting")}</span></span>
              {removing === p.id
                ? <Button autoFocus variant="outline" size="sm" className="min-h-11 border-destructive text-destructive hover:text-destructive" disabled={state === "pending"} onClick={() => run(() => removePerson(p.id), () => setRemoving(null))}>{t("removeSure")}</Button>
                : <Button variant="ghost" size="icon" aria-label={t("remove", { name: p.label })} onClick={() => setRemoving(p.id)}><X aria-hidden /></Button>}
            </li>
          ))}
        </ul>
      )}
      <p role="alert" className="font-semibold text-destructive empty:hidden">{state === "failed" && t("failed")}</p>
    </section>
  );
}
