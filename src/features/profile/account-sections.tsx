"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { deleteAccount, exportAccount, getFindable, setFindable, setMarketing, setSharesPrices } from "@/app/ucet/actions";
import { SignOut } from "@/components/sign-out";
import { Button } from "@/components/ui/button";
import { CheckRow } from "@/components/ui/check-row";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import { guestStore } from "@/lib/guest-store";
import { guestWallet } from "@/lib/guest-wallet";
import { clearDevice } from "@/lib/offline-store";
import { usePurchases } from "@/components/use-prices";
import { pantryBook } from "@/lib/pantry-book";
import { recipeBook } from "@/lib/recipe-book";
import { purchaseHistory } from "@/lib/purchase-history";
import { hasUserData } from "@/lib/schemas";

const link = "font-semibold text-primary underline underline-offset-4";

export function AccountSection() {
  const t = useTranslations("account");
  const { account, accountsEnabled } = useUserData();
  if (account) {
    return (
      <section className="grid justify-items-start gap-4 rounded-xl bg-card p-5 sm:p-6">
        <h2>{t("title")}</h2>
        <p className="max-w-full break-words">{t("signedInAs", { email: account.email ?? "" })}</p>
        <div className="flex flex-wrap gap-3">
          <SignOut variant="outline" />
          <Button asChild variant="ghost"><Link href="/ucet/nove-heslo">{t("changePassword")}</Link></Button>
        </div>
      </section>
    );
  }
  return (
    <section className="grid justify-items-start gap-4 rounded-xl bg-card p-5 sm:p-6">
      <h2>{t("title")}</h2>
      <p className="max-w-prose">{t(accountsEnabled ? "guest" : "disabled")}</p>
      {accountsEnabled && (
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href="/ucet/registrace">{t("signUp")}</Link></Button>
          <Button asChild variant="outline"><Link href="/ucet/prihlaseni">{t("signIn")}</Link></Button>
        </div>
      )}
    </section>
  );
}

function download(json: string) {
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "kosik-moje-data.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PrivacySection() {
  const t = useTranslations("privacy");
  const { account, data, guest, saveHealth, wallet } = useUserData();
  const history = useSyncExternalStore(purchaseHistory.subscribe, purchaseHistory.get, purchaseHistory.getServer);
  const purchases = usePurchases();
  const recipes = useSyncExternalStore(recipeBook.subscribe, recipeBook.get, recipeBook.getServer);
  const pantry = useSyncExternalStore(pantryBook.subscribe, pantryBook.get, pantryBook.getServer);
  const [cleared, setCleared] = useState(false);
  const comfort = useTranslations("comfort.history");
  const hasData = hasUserData(account ? data : guest) || wallet.length > 0 || history.length > 0 || purchases.length + recipes.length + pantry.length > 0;
  const [marketing, setMarketingState] = useState(account?.marketing ?? false);
  const [sharesPrices, setSharesState] = useState(account?.sharesPrices ?? false);
  const [findable, setFindableState] = useState<boolean | null>(null);
  const signedIn = account !== null;
  useEffect(() => {
    if (signedIn) getFindable().then(setFindableState, () => {});
  }, [signedIn]);
  const [failed, setFailed] = useState(false);

  const run = async (action: () => Promise<boolean>) => {
    setFailed(false);
    const ok = await action().catch(() => false);
    if (!ok) setFailed(true);
    return ok;
  };
  const exportData = () =>
    run(async () => {
      if (!account) {
        download(JSON.stringify({ exportedAt: new Date().toISOString(), ...guest, wallet, purchases, recipes, pantry, frequentItems: history }, null, 2));
        return true;
      }
      const result = await exportAccount();
      // Historie na serveru není, přidáme ji ze zařízení.
      if (result.ok) download(JSON.stringify({ ...JSON.parse(result.json), frequentItems: history }, null, 2));
      return result.ok;
    });

  return (
    <section className="grid justify-items-start gap-5 rounded-xl bg-card p-5 sm:p-6">
      <h2>{t("title")}</h2>
      <p>
        <Link href="/soukromi" className={link}>{t("policy")}</Link>, <Link href="/podminky" className={link}>{t("terms")}</Link>
      </p>
      {account && (
        <CheckRow
          checked={marketing}
          note={t("marketingNote")}
          onChange={async (e) => {
            const value = e.target.checked;
            setMarketingState(value);
            if (!(await run(async () => (await setMarketing(value)).ok))) setMarketingState(!value);
          }}
        >
          {t("marketing")}
        </CheckRow>
      )}
      {account && (
        <CheckRow
          checked={sharesPrices}
          note={t("sharesPricesNote")}
          onChange={async (e) => {
            const value = e.target.checked;
            setSharesState(value);
            if (!(await run(async () => (await setSharesPrices(value)).ok))) setSharesState(!value);
          }}
        >
          {t("sharesPrices")}
        </CheckRow>
      )}
      {findable !== null && (
        <CheckRow
          checked={findable} disabled={!data.profile.nickname && !findable}
          note={data.profile.nickname ? t("findableNote", { name: data.profile.nickname }) : t("findableNoName")}
          onChange={async (e) => {
            const value = e.target.checked;
            setFindableState(value);
            if (!(await run(async () => (await setFindable(value)).ok))) setFindableState(!value);
          }}
        >
          {t("findable")}
        </CheckRow>
      )}
      {data.health && (
        <div className="grid justify-items-start gap-2">
          <p className="max-w-prose">{t("health")}</p>
          <Confirm title={t("healthTitle")} text={t("healthText")} button={t("healthButton")} onConfirm={() => run(() => saveHealth(null))} />
        </div>
      )}
      {(history.length > 0 || cleared) && (
        <div className="grid justify-items-start gap-2">
          <h3>{comfort("title")}</h3>
          <p role="status" className="max-w-prose">{comfort(history.length ? "text" : "cleared")}</p>
          {history.length > 0 && <Button variant="outline" onClick={() => { void purchaseHistory.clear(); setCleared(true); }}>{comfort("clear")}</Button>}
        </div>
      )}
      <p><Link href="/historie" className={link}>{t("purchases")}</Link></p>
      {(account || hasData) && (
        <div className="grid justify-items-start gap-2">
          <p className="max-w-prose">{t("export")}</p>
          <Button variant="outline" onClick={exportData}>{t("exportButton")}</Button>
        </div>
      )}
      <div role="alert">{failed && <p className="font-semibold text-destructive">{t("failed")}</p>}</div>
      {account ? (
        <div className="grid justify-items-start gap-2">
          <p className="max-w-prose">{t("delete")}</p>
          <Confirm
            title={t("deleteTitle")} text={t("deleteText")} button={t("deleteButton")} word={t("deleteWord")}
            onConfirm={() =>
              run(async () => {
                const { ok } = await deleteAccount();
                if (ok) await clearDevice();
                // Plné načtení záměrně: vyčistí z paměti stránky všechna data účtu.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                if (ok) window.location.assign("/");
                return ok;
              })
            }
          />
        </div>
      ) : (
        hasData && (
          <div className="grid justify-items-start gap-2">
            <p className="max-w-prose">{t("clear")}</p>
            <Confirm
              title={t("clearTitle")} text={t("clearText")} button={t("clearButton")}
              onConfirm={async () => {
                guestStore.set(null);
                await clearDevice();
                return guestWallet.set(() => []);
              }}
            />
          </div>
        )
      )}
    </section>
  );
}

/** Potvrzení nevratné akce. S `word` ji odemkne až opsání slova. */
function Confirm({ title, text, button, word, onConfirm }: {
  title: string; text: string; button: string; word?: string; onConfirm: () => Promise<boolean>;
}) {
  const t = useTranslations("privacy");
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const blocked = word !== undefined && typed.trim().toLowerCase() !== word.toLowerCase();
  return (
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); setTyped(""); setFailed(false); }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-auto min-h-12 border-destructive py-2 whitespace-normal text-destructive hover:text-destructive">{button}</Button>
      </DialogTrigger>
      <DialogContent closeLabel={t("cancel")}>
        <DialogHeader className="pr-14 text-left">
          <DialogTitle className="text-2xl font-bold">{title}</DialogTitle>
          <DialogDescription className="text-base text-foreground">{text}</DialogDescription>
        </DialogHeader>
        {word && (
          <label className="grid gap-1 font-semibold">
            {t("typeWord", { word })}
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="font-normal" />
          </label>
        )}
        {failed && <p role="alert" className="font-semibold text-destructive">{t("failed")}</p>}
        <div className="flex flex-wrap gap-3">
          <Button
            variant="destructive" className="text-background" disabled={blocked || pending}
            onClick={async () => {
              setPending(true);
              const ok = await onConfirm();
              setPending(false);
              if (ok) setOpen(false);
              else setFailed(true);
            }}
          >
            {button}
          </Button>
          <Button variant="outline" onClick={() => setOpen(false)}>{t("cancel")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
