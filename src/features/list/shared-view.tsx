"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLiveList } from "@/components/live-list";
import { notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { storeActions } from "@/lib/item-actions";
import { listTransport, shareTokenSchema } from "@/lib/list-api";
import { createListStore, type ListStore } from "@/lib/list-sync";
import { sharedLists } from "@/lib/offline-store";
import { ListBody } from "./list-body";

const onHash = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

/** Token je v adrese za mřížkou, takže ho prohlížeč neposílá serveru ani jiným webům. */
export function SharedView() {
  const token = useSyncExternalStore(onHash, () => window.location.hash.slice(1), () => null);
  const t = useTranslations("list");
  if (token === null) return <h1>{t("shared")}</h1>;
  return shareTokenSchema.safeParse(token).success ? <Shared key={token} token={token} /> : <Gone />;
}

function Gone() {
  const t = useTranslations("list");
  return (
    <div role="alert" className="grid justify-items-start gap-4">
      <h1>{t("goneTitle")}</h1>
      <p className="max-w-prose">{t("gone")}</p>
      <Button asChild><Link href="/seznam">{t("mine")}</Link></Button>
    </div>
  );
}

function Shared({ token }: { token: string }) {
  const [store, setStore] = useState<ListStore | null>(null);
  const t = useTranslations("list");
  useEffect(() => {
    let active = true;
    void sharedLists.read().then((all) => {
      const known = all.find((l) => l.token === token);
      if (active) setStore(createListStore({ items: known?.items ?? [], ...(known && { outbox: known.outbox }) }, listTransport({ token })));
    });
    return () => {
      active = false;
    };
  }, [token]);
  return store ? <SharedList token={token} store={store} /> : <h1>{t("shared")}</h1>;
}

function SharedList({ token, store }: { token: string; store: ListStore }) {
  const t = useTranslations("list");
  const router = useRouter();
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  /** Dokud server poprvé neodpoví, nevíme, jestli je seznam prázdný. */
  const loaded = state.channel !== null || state.items.length > 0;
  useLiveList(state.status === "gone" ? null : store, state.channel);
  // Vrácení patří k tomuhle seznamu, mimo něj by se změna nemusela uložit do zařízení.
  useEffect(() => notice.hide, []);
  useEffect(() => {
    if (state.status === "gone") void sharedLists.remove(token);
    else if (loaded) void sharedLists.save(token, state);
  }, [token, state, loaded]);

  if (state.status === "gone") return <Gone />;
  if (!loaded) return <div className="grid gap-4"><h1>{t("shared")}</h1><p role="status">{t(state.status === "offline" ? "offline" : "loading")}</p></div>;
  return (
    <div className="grid gap-10">
      <ListBody
        title={t("shared")} items={state.items} state={state} actions={storeActions(store)}
        note={<p className="max-w-prose">{t("sharedHint")}</p>}
        empty={<p className="text-lg">{t("empty")}</p>}
      />
      <Button variant="ghost" className="justify-self-start" onClick={async () => { await sharedLists.remove(token); router.push("/seznam"); }}>{t("leave")}</Button>
    </div>
  );
}
