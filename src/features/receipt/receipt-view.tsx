"use client";

import { Camera, Refrigerator } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { readReceipt, type ReadReceipt, type ReceiptProblem } from "@/app/uctenka/actions";
import { Button } from "@/components/ui/button";
import { useUserData } from "@/components/user-data";
import { toDraft } from "@/features/pantry/fields";
import { PantryReview } from "@/features/pantry/review";
import { FileButton } from "@/features/wallet/file-button";
import { shrinkImage } from "@/lib/shrink-image";
import { ReceiptEditor, type SavedReceipt } from "./receipt-editor";
import { ShareStep } from "./share-step";

const MAX_BASE64 = 2_700_000;
/** Drobné písmo potřebuje velký obrázek. Když by se nevešel do požadavku, zmenšíme ho víc. */
async function prepare(file: File) {
  for (const size of [2600, 2000, 1500]) {
    const image = await shrinkImage(file, size);
    if (image.length <= MAX_BASE64) return image;
  }
  throw new Error("velký obrázek");
}

/** Účtenka: vyfotit, zkontrolovat, uložit do nákupů a případně sdílet ceny. */
export function ReceiptView() {
  const t = useTranslations("receipt");
  const { ready } = useUserData();
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<ReceiptProblem | "unreadable" | null>(null);
  const [receipt, setReceipt] = useState<ReadReceipt | null>(null);
  const [saved, setSaved] = useState<SavedReceipt | null>(null);
  const [stocking, setStocking] = useState(false);
  const router = useRouter();
  if (!ready) return <h1>{t("title")}</h1>;

  const read = async (file: File) => {
    setProblem(null);
    setReading(true);
    let image: string;
    try {
      image = await prepare(file);
    } catch {
      setReading(false);
      return setProblem("unreadable");
    }
    const answer = await readReceipt(image).catch(() => ({ ok: false as const, reason: "failed" as const }));
    setReading(false);
    if (answer.ok) setReceipt(answer.receipt);
    else setProblem(answer.reason);
  };
  const again = () => {
    setReceipt(null);
    setSaved(null);
    setStocking(false);
  };

  if (saved && stocking) {
    return (
      <div className="grid gap-6">
        <h1>{t("toPantry")}</h1>
        <PantryReview start={saved.food.slice(0, 100).map(toDraft)} hint={t("pantryHint")} onDone={() => router.push("/spiz")} onCancel={() => setStocking(false)} />
      </div>
    );
  }
  if (saved) return <div className="grid gap-6"><h1>{t("done")}</h1>{saved.food.length > 0 && <Button variant="outline" className="h-13 justify-self-start" onClick={() => { setStocking(true); window.scrollTo(0, 0); }}><Refrigerator aria-hidden />{t("toPantry")}</Button>}<ShareStep saved={saved} onAgain={again} /></div>;
  if (receipt) return <div className="grid gap-6"><h1>{t("check")}</h1><ReceiptEditor receipt={receipt} onSaved={(s) => { setSaved(s); window.scrollTo(0, 0); }} onCancel={again} /></div>;
  return (
    <div className="grid gap-6">
      <h1>{t("title")}</h1>
      <div className="grid max-w-2xl gap-4">
        <p>{t("intro")}</p>
        <FileButton icon={<Camera />} title={t("photo")} hint={t("photoHint")} disabled={reading} onFile={read} />
        <div role="status" className="empty:hidden">
          {reading && <p className="text-lg font-semibold">{t("reading")}</p>}
          {problem && <p className="rounded-md border-2 border-input bg-card px-4 py-3 font-semibold">{t(`problem.${problem}`)}</p>}
        </div>
        <p className="text-muted-foreground">{t("privacy")}</p>
        <Button asChild variant="ghost" className="justify-self-start"><Link href="/historie">{t("toHistory")}</Link></Button>
      </div>
    </div>
  );
}
