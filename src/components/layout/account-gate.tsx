"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { acceptTerms, importGuest } from "@/app/ucet/actions";
import { SignOut } from "@/components/sign-out";
import { Button } from "@/components/ui/button";
import { CheckRow } from "@/components/ui/check-row";
import { useUserData } from "@/components/user-data";
import { guidedSections } from "@/components/layout/nav-items";
import { guestStore } from "@/lib/guest-store";
import { guestWallet } from "@/lib/guest-wallet";
import { purchaseLog } from "@/lib/purchase-log";
import { pantryBook } from "@/lib/pantry-book";
import { recipeBook } from "@/lib/recipe-book";
import { hasUserData } from "@/lib/schemas";

/** Hlídá stavy, ve kterých by obsah aplikace mátl: chybějící souhlas a nedokončený převod. */
export function AccountGate({ children }: { children: ReactNode }) {
  const t = useTranslations("account");
  const { account, data, guest, guestWalletItems, walletStatus, saveFailed } = useUserData();
  const pathname = usePathname();
  const guestPurchases = useSyncExternalStore(purchaseLog.subscribe, purchaseLog.hasGuestData, () => false);
  const guestRecipes = useSyncExternalStore(recipeBook.subscribe, recipeBook.hasGuestData, () => false);
  const guestPantry = useSyncExternalStore(pantryBook.subscribe, pantryBook.hasGuestData, () => false);
  const waiting = account !== null && !account.needsTerms && (hasUserData(guest) || guestPurchases || guestRecipes || guestPantry || (walletStatus === "ok" && guestWalletItems.length > 0));

  /** Bez průvodce aplikace neví, co člověku nabízet. Profil zůstává přístupný, ať jde účet spravovat i smazat. */
  const router = useRouter();
  const unguided = account !== null && !account.needsTerms && !waiting && !data.profile.onboardedAt && guidedSections.some((s) => (s === "/" ? pathname === s : pathname.startsWith(s)));
  useEffect(() => {
    if (unguided) router.replace("/pruvodce");
  }, [unguided, router]);

  // Podmínky si musí jít přečíst i ten, kdo je ještě nepřijal.
  if (pathname === "/podminky" || pathname === "/soukromi") return children;
  if (account?.needsTerms) return <TermsForm />;
  if (waiting && !account.hasProfile) return <AutoTransfer />;
  if (unguided) return null;
  return (
    <>
      {saveFailed && (
        <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-md border-2 border-destructive px-4 py-3">
          <p className="font-semibold">{t("saveFailed")}</p>
          <Button size="sm" variant="outline" onClick={() => window.location.reload()}>{t("reload")}</Button>
        </div>
      )}
      {waiting && <TransferOffer />}
      {children}
    </>
  );
}

export function AccountUnavailable() {
  const t = useTranslations("account");
  return (
    <div role="alert" className="grid justify-items-start gap-5">
      <h1>{t("unavailableTitle")}</h1>
      <p className="max-w-prose">{t("unavailable")}</p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => window.location.reload()}>{t("reload")}</Button>
        <SignOut variant="outline" />
      </div>
    </div>
  );
}

function useTransfer() {
  const { guest, replaceData } = useUserData();
  const router = useRouter();
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  const run = useCallback(async () => {
    setState("pending");
    await guestWallet.load();
    const result = await importGuest(guest, guestWallet.get().items).catch(() => ({ ok: false as const }));
    if (!result.ok) return setState("failed");
    // Kdo má nastavení hotové z doby bez účtu, průvodce podruhé nepotřebuje.
    if (result.data.profile.onboardedAt && window.location.pathname === "/pruvodce") router.replace("/");
    replaceData(result.data, result.wallet, result.listsAvailable);
    guestStore.set(null);
    if (result.wallet) void guestWallet.set(() => []);
  }, [guest, replaceData, router]);
  return { state, run };
}

/** Nový účet: data z vyzkoušení se převedou sama. */
function AutoTransfer() {
  const t = useTranslations("account");
  const { state, run } = useTransfer();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run();
  }, [run]);
  return (
    <div role="status" className="grid justify-items-start gap-5">
      <h1>{t(state === "failed" ? "transferFailedTitle" : "transferring")}</h1>
      {state === "failed" && (
        <>
          <p className="max-w-prose">{t("transferFailed")}</p>
          <Button onClick={run}>{t("retry")}</Button>
        </>
      )}
    </div>
  );
}

/** Existující účet: data v zařízení mohou patřit někomu jinému, proto se ptáme. */
function TransferOffer() {
  const t = useTranslations("account");
  const { state, run } = useTransfer();
  return (
    <section className="mb-10 grid justify-items-start gap-3 rounded-xl bg-card p-5 sm:p-6">
      <h2>{t("offerTitle")}</h2>
      <p className="max-w-prose">{t("offer")}</p>
      {state === "failed" && <p role="alert" className="font-semibold text-destructive">{t("transferFailed")}</p>}
      <div className="flex flex-wrap gap-3">
        <Button disabled={state === "pending"} onClick={run}>{t("offerYes")}</Button>
        <Button disabled={state === "pending"} variant="outline" onClick={() => { guestStore.set(null); void guestWallet.set(() => []); }}>{t("offerNo")}</Button>
      </div>
    </section>
  );
}

function TermsForm() {
  const t = useTranslations("account");
  const router = useRouter();
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  const submit = async () => {
    setState("pending");
    const { ok } = await acceptTerms(marketing).catch(() => ({ ok: false }));
    if (ok) router.refresh();
    else setState("failed");
  };
  return (
    <div className="mx-auto grid w-full max-w-xl gap-6">
      <h1>{t("termsTitle")}</h1>
      <p>{t("termsIntro")}</p>
      <div className="grid gap-2 rounded-xl bg-card p-5 sm:p-6">
        <CheckRow checked={terms} onChange={(e) => setTerms(e.target.checked)}><TermsText /></CheckRow>
        <CheckRow checked={marketing} onChange={(e) => setMarketing(e.target.checked)}>{t("marketing")}</CheckRow>
      </div>
      {state === "failed" && <p role="alert" className="font-semibold text-destructive">{t("errors.generic")}</p>}
      <div className="flex flex-wrap gap-3">
        <Button disabled={!terms || state === "pending"} onClick={submit}>{t("continue")}</Button>
        <SignOut variant="ghost" />
      </div>
    </div>
  );
}

export function TermsText() {
  const t = useTranslations("account");
  const link = "font-semibold text-primary underline underline-offset-4";
  return t.rich("terms", {
    terms: (text) => <Link href="/podminky" target="_blank" className={link}>{text}</Link>,
    privacy: (text) => <Link href="/soukromi" target="_blank" className={link}>{text}</Link>,
  });
}
