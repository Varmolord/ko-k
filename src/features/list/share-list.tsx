"use client";

import { Copy, Share2, Users } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { getPeople, getSharing, setSharing, type Person } from "@/app/ucet/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import { People } from "./people";

/** Sdílení vlastního seznamu odkazem. Příjemce účet nepotřebuje. */
export function ShareList() {
  const t = useTranslations("list.share");
  const { account, accountsEnabled, list, lists } = useUserData();
  const listId = lists.active?.id ?? null;
  const [sharing, setState] = useState<{ available: boolean; token: string | null } | null>(null);
  const [status, setStatus] = useState<"idle" | "pending" | "copied" | "copyFailed" | "failed" | "stopped">("idle");
  /** null = databáze pozvánky ještě neumí. */
  const [people, setPeople] = useState<Person[] | null>(null);
  const loadPeople = useCallback(() => getPeople(listId).then(setPeople, () => {}), [listId]);
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState(false);
  const signedIn = account !== null;

  useEffect(() => {
    if (signedIn) getSharing(listId).then(setState, () => {});
    if (signedIn) void loadPeople();
  }, [signedIn, listId, loadPeople]);

  if (!accountsEnabled || (signedIn && !sharing?.available)) return null;
  const link = sharing?.token ? `${window.location.origin}/sdileny#${sharing.token}` : null;

  const change = async (on: boolean) => {
    setStatus("pending");
    setAsking(false);
    const result = await setSharing(on, listId).catch(() => ({ ok: false, token: null }));
    if (!result.ok) return setStatus("failed");
    setState({ available: true, token: result.token });
    setStatus(on ? "idle" : "stopped");
    // Se sdílením se mění i kanál pro živé změny.
    void list?.store.refresh();
  };
  const copy = () => navigator.clipboard.writeText(link!).then(() => setStatus("copied"), () => setStatus("copyFailed"));
  const send = () => navigator.share({ title: t("messageTitle"), url: link! }).catch(() => {});

  return (
    <>
      <button type="button" aria-label={t("title")} onClick={() => { setOpen(true); if (signedIn) void loadPeople(); }} className="grid size-12 shrink-0 place-items-center rounded-full bg-card text-primary hover:bg-accent">
        {sharing?.token || people?.length ? <Users className="size-6" aria-hidden /> : <Share2 className="size-6" aria-hidden />}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent closeLabel={t("close")} aria-describedby={undefined} bodyClassName="justify-items-start">
      <DialogHeader className="pr-14 text-left"><DialogTitle className="text-2xl font-bold">{t("title")}</DialogTitle></DialogHeader>
      {signedIn && people && <People listId={listId} people={people} onChange={loadPeople} />}
      {signedIn && people && <h3 className="mt-2 text-lg">{t("byLink")}</h3>}
      {!signedIn ? (
        <>
          <p>{t("guest")}</p>
          <Button asChild variant="outline"><Link href="/ucet/prihlaseni">{t("signIn")}</Link></Button>
        </>
      ) : link ? (
        <>
          <p>{t("on")}</p>
          <label className="grid w-full gap-1 font-semibold">
            {t("link")}
            <Input readOnly value={link} onFocus={(e) => e.target.select()} className="font-normal" />
          </label>
          <div className="flex flex-wrap gap-3">
            {typeof navigator.share === "function" && <Button onClick={send}><Share2 aria-hidden />{t("send")}</Button>}
            <Button variant="outline" onClick={copy}><Copy aria-hidden />{t("copy")}</Button>
            {asking ? (
              <>
                <Button variant="outline" className="border-destructive text-destructive hover:text-destructive" onClick={() => change(false)}>{t("stopSure")}</Button>
                <Button variant="ghost" onClick={() => setAsking(false)}>{t("keep")}</Button>
              </>
            ) : (
              <Button variant="ghost" className="text-destructive hover:text-destructive" disabled={status === "pending"} onClick={() => setAsking(true)}>{t("stop")}</Button>
            )}
          </div>
          {asking && <p>{t("stopText")}</p>}
        </>
      ) : (
        <>
          <p>{t("off")}</p>
          <Button disabled={status === "pending"} onClick={() => change(true)}><Share2 aria-hidden />{t("start")}</Button>
        </>
      )}
      <p role="status" className="font-semibold empty:hidden">{(["copied", "copyFailed", "failed", "stopped"] as const).filter((s) => s === status).map((s) => t(s))}</p>
      </DialogContent>
      </Dialog>
    </>
  );
}
