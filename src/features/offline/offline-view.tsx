"use client";

import bwip from "bwip-js/browser";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useUserData } from "@/components/user-data";
import { ListBody } from "@/features/list/list-body";
import { CardCode } from "@/features/wallet/card-code";
import { couponStatus } from "@/lib/coupons";
import { todayInPrague } from "@/lib/dates";
import { storeActions } from "@/lib/item-actions";
import { listTransport } from "@/lib/list-api";
import { createListStore, type ListStore } from "@/lib/list-sync";
import { offlineAccount, sharedLists, type AccountCopy } from "@/lib/offline-store";
import type { WalletItem } from "@/lib/schemas";

/** Knihovna je importovaná napevno, aby byla součástí offline kopie. */
const bundled = () => Promise.resolve(bwip);

type Saved = { account: AccountCopy | null; own: ListStore | null; shared: { token: string; store: ListStore }[] };

/** Seznam a karty bez internetu. Změny se zapisují do zařízení a odešlou se po připojení. */
export function OfflineView() {
  const t = useTranslations("offline");
  const list = useTranslations("list");
  const format = useFormatter();
  const user = useUserData();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [state, setState] = useState<"offline" | "checking" | "online">("offline");

  useEffect(() => {
    let active = true;
    void Promise.all([offlineAccount.read(), sharedLists.read()]).then(([account, shared]) => {
      if (!active) return;
      setSaved({
        account,
        own: account && createListStore({ items: account.items, outbox: account.outbox, status: "offline" }, listTransport({ user: account.userId })),
        shared: shared.map((l) => ({ token: l.token, store: createListStore({ items: l.items, outbox: l.outbox, status: "offline" }, listTransport({ token: l.token })) })),
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const check = async () => {
    setState("checking");
    const ok = await fetch("/api/seznam", { cache: "no-store", signal: AbortSignal.timeout(8000) }).then((r) => r.ok, () => false);
    setState(ok ? "online" : "offline");
    if (ok && saved) await Promise.all([saved.own?.refresh(), ...saved.shared.map((s) => s.store.refresh())]);
  };
  useEffect(() => {
    const online = () => void check();
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  });
  /** Zpátky tam, odkud nás výpadek poslal. Jen vlastní adresa, nic cizího. */
  const back = () => {
    const from = new URLSearchParams(window.location.search).get("z") ?? "";
    window.location.replace((/^\/[a-z-]+(\/[a-z-]+)?$/.test(from) && from !== "/offline" ? from : "/seznam") + window.location.hash);
  };

  if (!saved || !user.ready) return <h1>{t("title")}</h1>;
  const { addItem, addDish, updateItem, removeItems, removeUses } = user;
  const wallet = saved.account?.wallet ?? user.wallet;
  const empty = <p className="text-lg">{list("empty")}</p>;

  return (
    <div className="grid gap-12">
      <div className="grid justify-items-start gap-3 rounded-sm bg-paper-sale px-5 py-4 text-paper-ink">
        <h1>{t(state === "online" ? "onlineTitle" : "title")}</h1>
        <p role="status" className="max-w-prose">{t(state === "online" ? "online" : "text")}</p>
        {saved.account && state !== "online" && <p>{t("savedAt", { time: format.dateTime(new Date(saved.account.savedAt), { dateStyle: "short", timeStyle: "short" }) })}</p>}
        {state === "online"
          ? <Button onClick={back}>{t("back")}</Button>
          : <Button disabled={state === "checking"} onClick={check}>{t(state === "checking" ? "checking" : "retry")}</Button>}
      </div>

      <Codes wallet={wallet} />

      {saved.own
        ? <OfflineList title={list("title")} store={saved.own} onChange={(s) => offlineAccount.write({ ...saved.account!, items: s.items, outbox: s.outbox })} />
        : <ListBody level={2} title={list("title")} items={user.data.items} actions={{ addItem, addDish, updateItem, removeItems, removeUses }} empty={empty} />}
      {saved.shared.map(({ token, store }, i) => (
        <OfflineList key={token} title={saved.shared.length > 1 ? list("sharedN", { n: i + 1 }) : list("shared")} store={store} onChange={(s) => sharedLists.save(token, s)} />
      ))}
    </div>
  );
}

function OfflineList({ title, store, onChange }: { title: string; store: ListStore; onChange: (state: ReturnType<ListStore["get"]>) => unknown }) {
  const t = useTranslations("list");
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  useEffect(() => store.subscribe(() => void onChange(store.get())));
  if (state.status === "gone") return <p>{t("gone")}</p>;
  return <ListBody level={2} title={title} items={state.items} state={state} actions={storeActions(store)} empty={<p className="text-lg">{t("empty")}</p>} />;
}

/** Karty a platné slevy s kódem, jen k ukázání. */
function Codes({ wallet }: { wallet: WalletItem[] }) {
  const t = useTranslations("offline");
  const shared = useTranslations("wallet");
  const [shown, setShown] = useState<string | null>(null);
  const today = todayInPrague();
  const codes = wallet.flatMap((i) => {
    if (i.kind === "card") return [{ id: i.id, name: i.name, value: i.codeValue, type: i.codeType, color: i.color as string }];
    return i.code && !["used", "expired"].includes(couponStatus(i, today)) ? [{ id: i.id, name: i.store, value: i.code, type: i.codeType, color: "#10272e" }] : [];
  });
  const code = codes.find((c) => c.id === shown);
  if (codes.length === 0) return null;
  return (
    <section className="grid gap-4">
      <h2>{t("cards")}</h2>
      <ul className="flex flex-wrap gap-3">
        {codes.map((c) => (
          <li key={c.id}>
            <button type="button" style={{ background: c.color }} onClick={() => setShown(c.id)} className="font-label min-h-16 max-w-full cursor-pointer rounded-md border border-white/40 px-5 text-3xl font-bold break-words text-white">{c.name}</button>
          </li>
        ))}
      </ul>
      {code && (
        <Dialog open onOpenChange={(open) => !open && setShown(null)}>
          <DialogContent closeLabel={shared("close")} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <DialogHeader className="pr-10 text-left">
              <DialogTitle className="font-label text-4xl font-bold break-words">{code.name}</DialogTitle>
              <DialogDescription className="text-base">{shared("codeHint")}</DialogDescription>
            </DialogHeader>
            {code.type ? <CardCode codeType={code.type} codeValue={code.value} store={code.name} load={bundled} /> : <p className="rounded-md bg-white p-6 text-center text-3xl font-bold break-all text-[#10272e]">{code.value}</p>}
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
