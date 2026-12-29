"use client";

import { ChevronRight, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { SharedLink } from "@/components/shared-link";
import { Button } from "@/components/ui/button";
import { useMemberships } from "@/components/use-memberships";

/** Čekající pozvánky na cizí seznam. Bez přijetí se nic nesdílí. */
export function Invites() {
  const t = useTranslations("people");
  const main = useTranslations("list")("title");
  const router = useRouter();
  const { invites, answer } = useMemberships();
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  if (invites.length === 0) return null;
  const run = async (id: string, accept: boolean) => {
    setState("pending");
    const ok = await answer(id, accept);
    setState(ok ? "idle" : "failed");
    if (ok && accept) router.push(`/sdileny#${id}`);
  };
  return (
    <section aria-label={t("invites")} className="grid gap-3">
      {invites.slice(0, 5).map((i) => (
        <div key={i.id} className="grid gap-3 rounded-xl bg-deal p-5 text-deal-foreground">
          <p className="flex items-start gap-3 text-lg leading-snug"><Users className="mt-0.5 size-6 shrink-0" aria-hidden /><span className="min-w-0 break-words">{t.rich("invite", { owner: i.owner, list: i.name ?? main, b: (text) => <strong>{text}</strong> })}</span></p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={state === "pending"} onClick={() => run(i.id, true)}>{t("accept")}</Button>
            <Button variant="ghost" className="text-deal-foreground outline-deal-foreground! hover:bg-card/50 hover:text-deal-foreground" disabled={state === "pending"} onClick={() => run(i.id, false)}>{t("decline")}</Button>
          </div>
        </div>
      ))}
      <p role="alert" className="font-semibold text-destructive empty:hidden">{state === "failed" && t("failed")}</p>
    </section>
  );
}

/** Přijaté sdílené seznamy jako odkazy na úvodu. */
export function JoinedLists() {
  const t = useTranslations("people");
  const main = useTranslations("list")("title");
  const { joined } = useMemberships();
  if (joined.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h2>{t("joined")}</h2>
      <ul className="rounded-lg bg-card py-1">
        {joined.map((m) => (
          <li key={m.id}>
            <SharedLink id={m.id} className="flex min-h-16 items-center gap-4 rounded-lg px-4 py-2 hover:bg-accent">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary text-primary"><Users className="size-5.5" aria-hidden /></span>
              <span className="min-w-0 flex-1"><strong className="block leading-snug break-words">{m.name ?? main}</strong><span className="text-[0.9375rem] break-words text-muted-foreground">{t("from", { owner: m.owner })}</span></span>
              <ChevronRight className="size-5.5 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />
            </SharedLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
