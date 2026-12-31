"use client";

import { Camera, Check, PencilLine, ScanBarcode } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { findByCode } from "@/app/pridat/actions";
import { readPantry, type PantryProblem } from "@/app/spiz/actions";
import { notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import { productLabel } from "@/features/products/product-detail";
import { ProductPhoto } from "@/features/products/product-photo";
import { FileButton } from "@/features/wallet/file-button";
import { Scanner } from "@/features/wallet/scanner";
import { categoryFor } from "@/lib/art";
import type { OffProduct } from "@/lib/open-food-facts";
import { freshness, packSize, placeFor, places, type PantryItem } from "@/lib/pantry";
import { pantryBook } from "@/lib/pantry-book";
import { shrinkImage } from "@/lib/shrink-image";
import { normalizeText } from "@/lib/text";
import { cn } from "@/lib/utils";
import { CookFrom } from "./cook-from";
import { ShoppingPlan, type Plan } from "@/features/shopping/shopping-plan";
import { toDraft, type Draft } from "./fields";
import { ItemDialog } from "./item-dialog";
import { PantryReview } from "./review";
import { usePantry, usePantryFormat } from "./use-pantry";

const MAX_BASE64 = 2_700_000;
/** Drobný text na obalech potřebuje velký obrázek. */
async function prepare(file: File) {
  for (const size of [2400, 1800, 1300]) {
    const image = await shrinkImage(file, size);
    if (image.length <= MAX_BASE64) return image;
  }
  throw new Error("velký obrázek");
}
const SEARCH_FROM = 10;

type Problem = PantryProblem | "unreadable" | "code" | "codeFailed";

/** Spíž: co je doma, kolik toho je a co spotřebovat nejdřív. */
export function PantryView() {
  const t = useTranslations("pantry");
  const { ready } = useUserData();
  const items = usePantry();
  const [busy, setBusy] = useState<"photo" | "code" | null>(null);
  const [scanning, setScanning] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [review, setReview] = useState<{ drafts: Draft[]; hint: string } | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    void pantryBook.sync();
  }, []);
  if (!ready) return <h1>{t("title")}</h1>;

  const check = (drafts: Draft[], hint: string) => {
    setReview({ drafts, hint });
    window.scrollTo(0, 0);
  };
  const photo = async (file: File) => {
    setProblem(null);
    setBusy("photo");
    const image = await prepare(file).catch(() => null);
    const answer = image === null ? { ok: false as const, reason: "unreadable" as const } : await readPantry(image).catch(() => ({ ok: false as const, reason: "failed" as const }));
    setBusy(null);
    if (answer.ok) check(answer.items.map(toDraft), t("checkPhoto"));
    else setProblem(answer.reason);
  };
  const code = async (value: string) => {
    setScanning(false);
    setProblem(null);
    setBusy("code");
    const answer = await findByCode(value).catch(() => ({ ok: false as const, reason: "failed" as const }));
    setBusy(null);
    if (answer.ok) check([toDraft(fromProduct(answer.product))], t("checkCode"));
    else setProblem(answer.reason === "unknown" ? "code" : "codeFailed");
  };
  const manual = () => {
    setProblem(null);
    check([toDraft({ name: "", category: "other", amount: null, unit: "g", expires: null, dateKind: null, place: "pantry", image: null })], t("checkManual"));
  };

  if (review) {
    const close = () => {
      setReview(null);
      window.scrollTo(0, 0);
    };
    return <div className="grid gap-6"><h1>{t("check")}</h1><PantryReview start={review.drafts} hint={review.hint} onDone={close} onCancel={close} /></div>;
  }
  if (plan) {
    const back = () => {
      setPlan(null);
      window.scrollTo(0, 0);
    };
    return <div className="grid gap-6"><h1 className="sr-only">{t("cook.title")}</h1><ShoppingPlan plan={plan} onAgain={back} againLabel={t("back")} /></div>;
  }
  return (
    <div className="grid gap-8">
      <div className="grid gap-4">
        <h1>{t("title")}</h1>
        {items.length === 0 && <p className="max-w-prose text-lg">{t("intro")}</p>}
        <div className="grid gap-3 lg:grid-cols-[2fr_1fr_1fr]">
          <FileButton icon={<Camera />} title={t("photo")} hint={t("photoHint")} disabled={busy !== null} onFile={photo} />
          <div className="grid grid-cols-2 gap-3 lg:contents">
            <Button variant="outline" className="h-auto min-h-14 rounded-lg whitespace-normal" disabled={busy !== null} onClick={() => setScanning(true)}><ScanBarcode aria-hidden />{t("scan")}</Button>
            <Button variant="outline" className="h-auto min-h-14 rounded-lg whitespace-normal" disabled={busy !== null} onClick={manual}><PencilLine aria-hidden />{t("manual")}</Button>
          </div>
        </div>
        <div role="status" className="empty:hidden">
          {busy && <p className="text-lg font-semibold">{t(busy === "photo" ? "reading" : "searching")}</p>}
          {problem && <p className="rounded-md border-2 border-input bg-card px-4 py-3 font-semibold">{t(`problem.${problem}`)}</p>}
        </div>
        <p className="max-w-prose text-muted-foreground">{t("privacy")}</p>
      </div>
      {items.length > 0 && <Stock items={items} onPlan={(next) => { setPlan(next); window.scrollTo(0, 0); }} />}
      {scanning && (
        <Dialog open onOpenChange={(open) => !open && setScanning(false)}>
          <DialogContent closeLabel={t("close")}>
            <DialogHeader className="pr-14 text-left">
              <DialogTitle className="text-2xl font-bold">{t("scan")}</DialogTitle>
              <DialogDescription className="text-base">{t("scanHint")}</DialogDescription>
            </DialogHeader>
            <Scanner onCode={({ value }) => void code(value)} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function fromProduct(product: OffProduct) {
  const category = categoryFor(product.name) ?? "other";
  const size = packSize(product.quantity);
  return { name: productLabel(product).slice(0, 80), category, amount: size?.amount ?? 1, unit: size?.unit ?? ("pcs" as const), expires: null, dateKind: null, place: placeFor(category), image: product.image };
}

function Stock({ items, onPlan }: { items: PantryItem[]; onPlan: (plan: Plan) => void }) {
  const t = useTranslations("pantry");
  const { today } = useUserData();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const undo = useTranslations("comfort")("undo");
  const text = normalizeText(query);
  const shown = items.filter((i) => normalizeText(i.name).includes(text));
  const urgent = shown.filter((i) => ["past", "soon"].includes(freshness(i, today)));
  const groups = [
    { key: "urgent" as const, items: urgent },
    ...places.map((place) => ({ key: place, items: shown.filter((i) => i.place === place && !urgent.includes(i)) })),
  ].filter((g) => g.items.length);
  const edited = items.find((i) => i.id === open);
  const used = (item: PantryItem) => {
    void pantryBook.remove(item.id);
    notice.show(t("usedUp", { name: item.name }), { label: undo, run: () => void pantryBook.save(item) });
  };
  return (
    <>
      <CookFrom items={items} onPlan={onPlan} />
      {items.length >= SEARCH_FROM && <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("search")} placeholder={t("search")} className="max-w-xl" />}
      <p role="status" className="empty:hidden">{text && shown.length === 0 && t("nothing")}</p>
      <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
        {groups.map((g) => (
          <section key={g.key} className="grid min-w-0 gap-3">
            <h2>{t(g.key === "urgent" ? "urgent" : `places.${g.key}`)}</h2>
            <ul className="rounded-lg bg-card py-1">{g.items.map((i) => <Row key={i.id} item={i} onOpen={() => setOpen(i.id)} onUsed={() => used(i)} />)}</ul>
          </section>
        ))}
      </div>
      {edited && <ItemDialog key={edited.id} item={edited} onUsed={() => used(edited)} onClose={() => setOpen(null)} />}
    </>
  );
}

function Row({ item, onOpen, onUsed }: { item: PantryItem; onOpen: () => void; onUsed: () => void }) {
  const t = useTranslations("pantry");
  const { today } = useUserData();
  const show = usePantryFormat();
  const state = freshness(item, today);
  return (
    <li className="flex items-center gap-1 pr-2">
      <button type="button" onClick={onOpen} className="flex min-h-17 min-w-0 flex-1 items-center gap-3 rounded-lg py-2 pl-3 text-left hover:bg-accent">
        <ProductPhoto src={item.image} name={item.name} category={item.category} className="size-12" />
        <span className="min-w-0 flex-1 leading-snug">
          <strong className="block font-semibold break-words">{item.name}</strong>
          <span className={cn("block text-sm", state === "past" ? "font-semibold text-destructive" : state === "soon" ? "font-semibold text-primary" : "text-muted-foreground")}>{show.expiry(item, today)}</span>
        </span>
        <span className="shrink-0 font-display font-bold tabular-nums">{item.amount === null ? <span className="font-sans text-sm font-normal text-muted-foreground">{t("noAmount")}</span> : show.amount(item.amount, item.unit)}</span>
        <span className="sr-only">, {t("edit")}</span>
      </button>
      <Button type="button" variant="ghost" size="icon" aria-label={t("usedItem", { name: item.name })} title={t("used")} onClick={onUsed}><Check aria-hidden /></Button>
    </li>
  );
}
