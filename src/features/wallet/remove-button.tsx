"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Mazání na dvě ťuknutí, druhé je potvrzení. */
export function RemoveButton({ onRemove, name }: { onRemove: () => Promise<boolean>; name?: string }) {
  const t = useTranslations("wallet");
  const [state, setState] = useState<"idle" | "ask" | "pending" | "failed">("idle");
  const click = async () => {
    if (state !== "ask") return setState("ask");
    setState("pending");
    if (!(await onRemove())) setState("failed");
  };
  return (
    <>
      <Button variant="ghost" className="text-destructive hover:text-destructive" disabled={state === "pending"} onClick={click}>
        {t(state === "ask" ? "removeSure" : "remove")}{name && <span className="sr-only">: {name}</span>}
      </Button>
      {state === "ask" && <Button variant="outline" onClick={() => setState("idle")}>{t("keep")}</Button>}
      {state === "failed" && <p role="alert" className="self-center font-semibold text-destructive">{t("saveFailed")}</p>}
    </>
  );
}
