"use client";

import { ClipboardPaste } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { addProduct, loadSample, type AddResult } from "@/app/porovnavac/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { findLink } from "@/lib/find-link";
import { emptyItem } from "@/lib/compare-item";
import type { CompareItem } from "@/lib/schemas";
import { EditDialog } from "./edit-dialog";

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
  const id = useId();
  const [text, setText] = useState(shared ?? "");
  const [pasteFailed, setPasteFailed] = useState(false);
  const canPaste = useSyncExternalStore(never, () => typeof navigator.clipboard?.readText === "function", () => false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Exclude<AddResult, { type: "item" }> | null>(null);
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
          </div>
        )}
        {result?.type === "choices" && (
          <div className="grid gap-3 rounded-md border-2 border-primary bg-card p-5">
            <h2 className="text-2xl">{t(result.items.length ? "choose.title" : "choose.none")}</h2>
            <p>{t(result.items.length ? "choose.hint" : "choose.noneHint")}</p>
            <ul className="divide-y">
              {result.items.slice(0, 8).map((item) => (
                <li key={item.key} className="flex items-center justify-between gap-4 py-2">
                  <span className="min-w-0">
                    <span className="block font-semibold break-words">{item.name}</span>
                    <span className="text-muted-foreground">
                      {[item.brand, item.amount && t(`amount.${item.amount.unit}`, { value: item.amount.value })].filter(Boolean).join(", ") || t("choose.noDetail")}
                    </span>
                  </span>
                  <Button
                    variant="outline" disabled={taken.includes(item.key)}
                    onClick={() => done(item)}
                  >
                    {t(taken.includes(item.key) ? "choose.taken" : "choose.pick")}
                    <span className="sr-only">: {[item.name, item.brand].filter(Boolean).join(", ")}</span>
                  </Button>
                </li>
              ))}
            </ul>
            <Button variant="outline" className="justify-self-start" onClick={startManual}>{t("choose.other")}</Button>
          </div>
        )}
      </div>
      {manual && <EditDialog item={manual} isNew onClose={() => setManual(null)} onSave={done} />}
    </section>
  );
}
