"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { signOut } from "@/app/ucet/actions";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { isEmpty } from "@/lib/list-sync";
import { purchaseLog } from "@/lib/purchase-log";
import { pantryBook } from "@/lib/pantry-book";
import { recipeBook } from "@/lib/recipe-book";
import { clearDevice } from "@/lib/offline-store";

const unsaved = () => purchaseLog.pending() || recipeBook.pending() || pantryBook.pending();

/** Odhlášení smaže ze zařízení offline kopii. Neuložené změny nejdřív zkusí odeslat. */
export function SignOut({ variant }: { variant: "outline" | "ghost" }) {
  const t = useTranslations("account");
  const { list } = useUserData();
  const [state, setState] = useState<"idle" | "pending" | "unsaved" | "failed">("idle");
  const click = async () => {
    if (state !== "unsaved" && list && (!isEmpty(list.state.outbox) || unsaved())) {
      setState("pending");
      await Promise.all([list.store.refresh(), purchaseLog.sync(), recipeBook.sync(), pantryBook.sync()]);
      if (!isEmpty(list.store.get().outbox) || unsaved()) return setState("unsaved");
    }
    setState("pending");
    try {
      await clearDevice();
      await signOut();
      // Plné načtení záměrně: vyčistí z paměti stránky všechna data účtu.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch {
      setState("failed");
    }
  };
  return (
    <>
      <Button variant={variant} disabled={state === "pending"} onClick={click}>{t(state === "unsaved" ? "signOutAnyway" : "signOut")}</Button>
      {(state === "unsaved" || state === "failed") && <p role="alert" className="basis-full font-semibold text-destructive">{t(state === "unsaved" ? "signOutUnsaved" : "signOutFailed")}</p>}
    </>
  );
}
