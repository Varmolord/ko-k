"use client";

import { ClipboardPaste } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { addProduct, loadSample, type AddResult } from "@/app/porovnavac/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { findLink } from "@/lib/find-link";
import { emptyItem } from "@/lib/compare-item";
import { ProductDetail } from "@/features/products/product-detail";
import { ProductPhoto } from "@/features/products/product-photo";
import type { Candidate } from "@/lib/providers/types";
import type { CompareItem } from "@/lib/schemas";
import { EditDialog } from "./edit-dialog";
import { startOf, useItemFormat } from "./use-item-format";

const never = () => () => {};
const isUrl = (text: string) => /^(https?:\/\/|www\.)/i.test(text.trim());

export function AddProduct({ label, taken, showSample, shared, onAdd, onSample }: {
  label: string;
  taken: string[];
  showSample: boolean;
  /** Odkaz poslaný do aplikace přes Sdílet v telefonu. */
  shared: string | null;
  onAdd: (items: CompareItem[]) => void;
  onSample: (items: CompareItem[]) => void;
}) {
  const t = useTranslations("compare");
  const product = useTranslations("product");
  const id = useId();
  const [text, setText] = useState(shared ?? "");
  const [pasteFailed, setPasteFailed] = useState(false);
  const canPaste = useSyncExternalStore(never, () => typeof navigator.clipboard?.readText === "function", () => false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Exclude<AddResult, { type: "item" }> | null>(null);
  const [detail, setDetail] = useState<Candidate | null>(null);
  const cells = useItemFormat();
  const [manual, setManual] = useState<CompareItem | null>(null);

  const done = (item: CompareItem) => {
    onAdd([item]);
    setText("");
    setResult(null);
    setManual(null);
  };
  const load = async (text: string) => {
    if (text.trim().length < 2) return;
    setPending(true);
    setResult(null);
    const answer = await addProduct(text).catch((): AddResult => ({ type: "problem", problem: "unreachable" }));
    setPending(false);
    if (answer.type === "item") done(answer.item);
    else setResult(answer);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void load(text);
  };
  const paste = async () => {
    const clip = (await navigator.clipboard.readText().catch(() => "")).trim().slice(0, 2000);
    if (!clip) return setPasteFailed(true);
    const link = findLink(clip) ?? clip;
    setPasteFailed(false);
    setText(link);
    if (isUrl(link)) void load(link);
  };
  const started = useRef(false);
  useEffect(() => {
    if (!shared || started.current) return;
    started.current = true;
    // Adresa se vyčistí, aby obnovení stránky nenačítalo produkt znovu.
    window.history.replaceState(null, "", "/porovnavac");
    void load(shared);
  });
  const found = result?.type === "choices" ? result.items : [];
  // Z obou zdrojů něco, ať dlouhý seznam potravin nevytlačí nabídky obchodů.
  const choices = [...found.filter((c) => !c.partner).slice(0, 6), ...found.filter((c) => c.partner).slice(0, 6)];
  const startManual = () =>
    setManual(emptyItem(`manual-${Date.now()}`, isUrl(text) ? "" : text.trim().slice(0, 120), new Date().toISOString()));

  return (
    <section className="grid gap-4">
      <form onSubmit={submit} className="grid max-w-2xl gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label htmlFor={id} className="text-lg font-semibold sm:col-span-2">{label}</label>
        <Input
          id={id} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder={t("add.placeholder")}
          autoCapitalize="none" aria-describedby={`${id}-hint`} className="h-13 text-lg"
        />
        <Button type="submit" className="h-13 text-lg" disabled={pending}>{t(pending ? "add.working" : "add.submit")}</Button>
        <p id={`${id}-hint`} className="text-muted-foreground sm:col-span-2">{t("add.hint")}</p>
      </form>
      <div className="flex flex-wrap items-center gap-2">
        {canPaste && <Button variant="outline" onClick={paste}><ClipboardPaste aria-hidden />{t("add.paste")}</Button>}
        <Button variant="outline" onClick={startManual}>{t("add.manual")}</Button>
        {showSample && (["oat", "headphones"] as const).map((set) => (
          <Button key={set} variant="ghost" onClick={async () => onSample(await loadSample(set).catch(() => []))}>{t(`sample.${set}`)}</Button>
        ))}
      </div>

      {pasteFailed && <p role="alert" className="font-semibold">{t("add.pasteFailed")}</p>}
      <div role="status" className="max-w-2xl empty:hidden">
        {result?.type === "problem" && (
          <div className="rounded-md border-2 border-input bg-card px-4 py-3">
            <p className="font-semibold">{t(`problem.${result.problem}`)}</p>
            <p>{t("problem.next")}</p>
            {result.problem === "noProduct" && isUrl(text) && (
              <Link href={`/nakoupit?recept=${encodeURIComponent(text.trim())}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("problem.recipe")}</Link>
            )}
          </div>
        )}
        {result?.type === "choices" && (
          <div className="grid gap-3 rounded-md border-2 border-primary bg-card p-5">
            <h2 className="text-2xl">{t(result.items.length ? "choose.title" : "choose.none")}</h2>
            <p>{!result.items.length ? t("choose.noneHint") : choices.some((c) => c.partner) ? product("chooseHint") : t("choose.hint")}</p>
            <ul className="divide-y">
              {choices.map((item) => (
                <li key={item.key} className="grid grid-cols-[4rem_1fr] items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[4rem_1fr_auto]">
                  <ProductPhoto src={item.image} name={item.name} className="size-16" />
                  <span className="min-w-0">
                    <span className="block font-semibold break-words">{item.name}</span>
                    <span className="text-muted-foreground">
                      {[item.brand, item.amount && t(`amount.${item.amount.unit}`, { value: item.amount.value })].filter(Boolean).join(", ") || t("choose.noDetail")}
                    </span>
                    {item.partner && <span className="block">{cells.price(item)}, {cells.source(item)}</span>}
                  </span>
                  <span className="col-span-full flex flex-wrap gap-2 sm:col-span-1">
                    {item.source === "off" && <Button variant="link" className="underline max-sm:order-last" aria-label={product("openOf", { name: item.name })} onClick={() => setDetail(item)}>{product("open")}</Button>}
                    <Button
                      variant="outline" disabled={taken.includes(item.key)}
                      onClick={() => done(item)}
                    >
                      {t(taken.includes(item.key) ? "choose.taken" : "choose.pick")}
                      <span className="sr-only">: {[item.name, item.brand].filter(Boolean).join(", ")}</span>
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
            <Button variant="outline" className="justify-self-start" onClick={startManual}>{t("choose.other")}</Button>
          </div>
        )}
      </div>
      {detail && <ProductDetail start={startOf(detail)} onClose={() => setDetail(null)} />}
      {manual && <EditDialog item={manual} isNew onClose={() => setManual(null)} onSave={done} />}
    </section>
  );
}
