"use client";

import { Check, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { setSharesPrices } from "@/app/ucet/actions";
import { sharePrices } from "@/app/uctenka/actions";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { chains } from "@/lib/stores";
import type { SavedReceipt } from "./receipt-editor";

type State = "ask" | "sending" | "failed" | "declined" | { sent: number };

/** Po uložení nákupu: sdílet ceny ostatním. Bez výslovného souhlasu se nic nepošle. */
export function ShareStep({ saved, onAgain }: { saved: SavedReceipt; onAgain: () => void }) {
  const t = useTranslations("receipt.share");
  const main = useTranslations("receipt");
  const format = useFormatter();
  const router = useRouter();
  const { account, accountsEnabled, today } = useUserData();
  const { shareable, store } = saved;
  const fresh = Date.parse(today) - Date.parse(saved.date) <= 60 * 86_400_000;
  const possible = shareable.length > 0 && store !== null && chains.includes(store) && fresh;
  const agreed = account?.sharesPrices ?? null;
  const [state, setState] = useState<State>(agreed && possible ? "sending" : agreed === false ? "declined" : "ask");
  const started = useRef(false);

  const send = async () => {
    setState("sending");
    const count = await sharePrices({ purchase: saved.purchase, store, branch: saved.branch, date: saved.date, items: shareable }).catch(() => null);
    setState(count === null ? "failed" : { sent: count });
  };
  useEffect(() => {
    // Kdo sdílení zapnul dřív, toho se znovu neptáme.
    if (!agreed || !possible || started.current) return;
    started.current = true;
    void send();
  });
  const agree = async () => {
    setState("sending");
    started.current = true;
    if ((await setSharesPrices(true).catch(() => ({ ok: false }))).ok) {
      await send();
      // Ať se u další účtenky neptáme znovu.
      router.refresh();
    }
    else setState("failed");
  };
  const decline = () => {
    setState("declined");
    void setSharesPrices(false).then(() => router.refresh(), () => {});
  };

  return (
    <div className="grid max-w-2xl gap-6">
      <p role="status" className="flex items-start gap-3 text-lg font-semibold"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-5" strokeWidth={3} aria-hidden /></span>{main("saved", { count: saved.count })}</p>
      {account ? (
        <section className="grid gap-3 rounded-lg bg-card p-5">
          <h2 className="flex items-center gap-3 text-xl"><Users className="size-6 text-primary" aria-hidden />{t("title")}</h2>
          {!possible ? <p>{t(shareable.length === 0 ? "noProducts" : !fresh ? "tooOld" : "unknownStore")}</p> : (
            <div role="status" className="grid gap-3">
              {state === "ask" && (
                <>
                  <p>{t("text", { count: shareable.length })}</p>
                  <p className="text-muted-foreground">{t("what", { store, date: format.dateTime(new Date(`${saved.date}T12:00:00Z`), { day: "numeric", month: "numeric" }) })}</p>
                  <div className="flex flex-wrap gap-3">
                    <Button className="h-13 font-bold" onClick={agree}>{t("yes")}</Button>
                    <Button variant="outline" className="h-13" onClick={decline}>{t("no")}</Button>
                  </div>
                </>
              )}
              {state === "sending" && <p className="font-semibold">{t("sending")}</p>}
              {state === "failed" && <><p className="font-semibold">{t("failed")}</p><Button variant="outline" className="justify-self-start" onClick={agreed ? send : agree}>{t("retry")}</Button></>}
              {state === "declined" && <p>{t("declined")}</p>}
              {typeof state === "object" && <p className="font-semibold">{t("sent", { count: state.sent })}</p>}
            </div>
          )}
        </section>
      ) : accountsEnabled && <p className="text-muted-foreground">{t("guest")}</p>}
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline"><Link href="/historie">{main("toHistory")}</Link></Button>
        <Button variant="ghost" onClick={onAgain}>{main("again")}</Button>
      </div>
    </div>
  );
}
