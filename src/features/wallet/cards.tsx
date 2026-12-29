"use client";

import { Camera, Image as ImageIcon, Keyboard, Maximize2, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { Empty } from "@/components/empty";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useUserData } from "@/components/user-data";
import { newId } from "@/lib/item-actions";
import { cardProblem, guessCodeType, type CardProblem } from "@/lib/cards";
import type { WalletCard } from "@/lib/deals";
import { readCode } from "@/lib/read-code";
import { cardColors, codeTypeSchema, type CodeType } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { CardCode } from "./card-code";
import { CardTiles } from "./show-code";
import { ChoiceBody, choiceClass, FileButton } from "./file-button";
import { RemoveButton } from "./remove-button";
import { Scanner } from "./scanner";

type Draft = Pick<WalletCard, "name" | "codeValue" | "codeType" | "color"> & { id: string | null; typed: boolean };

export function Cards({ open: initial }: { open: string | null }) {
  const t = useTranslations("wallet");
  const { wallet, data: { profile }, saveProfile, removeWalletItem } = useUserData();
  const cards = wallet.filter((i): i is WalletCard => i.kind === "card");
  const [shown, setShown] = useState<string | null>(initial);
  const [draft, setDraft] = useState<Draft | "choose" | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const card = cards.find((c) => c.id === shown);
  const first = cards[0];
  const addButton = <Button className={cn("h-13 text-lg", cards.length > 0 && "justify-self-start")} onClick={() => { setSaved(null); setDraft("choose"); }}><Plus aria-hidden />{t("card.add")}</Button>;

  return (
    <div className="grid gap-6">
      <div role="status" className="empty:hidden">
        {saved && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-secondary px-5 py-3">
            <p className="font-semibold">{t("card.saved", { name: saved })}</p>
            {!profile.loyaltyCards && <Button size="sm" variant="outline" className="h-11" onClick={() => saveProfile({ loyaltyCards: true })}>{t("card.remind")}</Button>}
          </div>
        )}
      </div>
      {cards.length === 0 && <Empty title={t("card.emptyTitle")} text={t("card.empty")}>{addButton}</Empty>}
      {first && (
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr] lg:items-start">
          <section className="grid gap-1 rounded-xl bg-white p-3 text-[#14204a]">
            <div className="flex items-center justify-between gap-3 pt-1 pl-3">
              <h2 className="min-w-0 break-words">{first.name}</h2>
              <button type="button" onClick={() => setShown(first.id)} aria-label={t("showCard", { name: first.name })} className="grid size-11 shrink-0 place-items-center rounded-full bg-[#dbe6ff] text-[#1e3a9e] outline-[#1e3a9e]!"><Maximize2 className="size-5" aria-hidden /></button>
            </div>
            <CardCode codeType={first.codeType} codeValue={first.codeValue} store={first.name} awake={false} />
          </section>
          {cards.length > 1 && <CardTiles cards={cards.slice(1)} onPick={(c) => setShown(c.id)} />}
        </div>
      )}
      {cards.length > 0 && addButton}

      {card && (
        <Dialog open onOpenChange={(open) => !open && setShown(null)}>
          <DialogContent closeLabel={t("close")}>
            <DialogHeader className="pr-14 text-left">
              <DialogTitle className="text-2xl font-bold break-words">{card.name}</DialogTitle>
              <DialogDescription className="text-base">{t("codeHint")}</DialogDescription>
            </DialogHeader>
            <CardCode codeType={card.codeType} codeValue={card.codeValue} store={card.name} />
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => { setShown(null); setDraft({ ...card, typed: false }); }}>{t("edit")}</Button>
              <RemoveButton onRemove={() => removeWalletItem(card.id)} />
            </div>
          </DialogContent>
        </Dialog>
      )}
      {draft && (
        <Dialog open onOpenChange={(open) => !open && setDraft(null)}>
          <DialogContent closeLabel={t("close")}>
            {draft === "choose"
              ? <ChooseWay onDraft={setDraft} />
              : <CardForm draft={draft} onSaved={(name) => { setDraft(null); setSaved(name); }} />}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function ChooseWay({ onDraft }: { onDraft: (draft: Draft) => void }) {
  const t = useTranslations("wallet.add");
  const { wallet } = useUserData();
  const [scanning, setScanning] = useState(false);
  const [state, setState] = useState<"idle" | "pending" | "notFound" | "scanFailed">("idle");
  const color = cardColors[wallet.filter((i) => i.kind === "card").length % cardColors.length]!;
  const found = (code: { value: string; type: CodeType }) => onDraft({ id: null, name: "", codeValue: code.value, codeType: code.type, color, typed: false });

  const fromPhoto = async (file: File) => {
    setState("pending");
    setScanning(false);
    try {
      const code = await readCode(file);
      if (code) return found(code);
      setState("notFound");
    } catch {
      setState("scanFailed");
    }
  };

  return (
    <>
      <DialogHeader className="pr-14 text-left">
        <DialogTitle className="text-2xl font-bold">{t("title")}</DialogTitle>
        <DialogDescription className="text-base">{t("private")}</DialogDescription>
      </DialogHeader>
      {scanning && <Scanner onCode={found} />}
      <div className="grid gap-3">
        {!scanning && (
          <button type="button" className={`${choiceClass} cursor-pointer`} onClick={() => { setState("idle"); setScanning(true); }}>
            <ChoiceBody icon={<Camera />} title={t("scan")} hint={t("scanHint")} />
          </button>
        )}
        <FileButton icon={<ImageIcon />} title={t("photo")} hint={t("photoHint")} disabled={state === "pending"} onFile={fromPhoto} />
        <button type="button" className={`${choiceClass} cursor-pointer`} onClick={() => onDraft({ id: null, name: "", codeValue: "", codeType: "ean13", color, typed: true })}>
          <ChoiceBody icon={<Keyboard />} title={t("manual")} hint={t("manualHint")} />
        </button>
      </div>
      <p role="status" className="font-semibold empty:hidden">{state !== "idle" && t(state)}</p>
    </>
  );
}

function CardForm({ draft, onSaved }: { draft: Draft; onSaved: (name: string) => void }) {
  const t = useTranslations("wallet");
  const { saveWalletItem, data: { profile } } = useUserData();
  const [form, setForm] = useState(draft);
  /** Dokud uživatel typ nevybere sám, odhadne se z opsaného čísla. */
  const [typeChosen, setTypeChosen] = useState(!draft.typed);
  const [problem, setProblem] = useState<CardProblem | "name" | "save" | null>(null);
  const [pending, setPending] = useState(false);
  const stores = useId();
  const codeType = typeChosen ? form.codeType : guessCodeType(form.codeValue.trim());

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const name = form.name.trim();
    // Číslo na kartě bývá rozdělené mezerami, v kódu nejsou.
    const codeValue = draft.typed && /^[\d\s]+$/.test(form.codeValue) ? form.codeValue.replace(/\s/g, "") : form.codeValue.trim();
    if (!name) return setProblem("name");
    const type = typeChosen ? form.codeType : guessCodeType(codeValue);
    const found = cardProblem({ name, codeType: type, codeValue });
    if (found) return setProblem(found);
    setPending(true);
    const ok = await saveWalletItem({ kind: "card", id: draft.id ?? newId(), name, codeType: type, codeValue, color: form.color });
    setPending(false);
    if (ok) onSaved(name);
    else setProblem("save");
  };
  const label = "grid gap-1 font-semibold";

  return (
    <>
      <DialogHeader className="pr-14 text-left">
        <DialogTitle className="text-2xl font-bold">{t(draft.id ? "card.editTitle" : "card.formTitle")}</DialogTitle>
        <DialogDescription className="text-base">{t(draft.typed ? "card.typeIt" : "card.found")}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} noValidate className="grid gap-5">
        <label className={label}>
          {t("card.name")}
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} list={stores} placeholder={t("card.namePlaceholder")} autoComplete="off" className="font-normal" />
          <datalist id={stores}>{profile.stores.map((s) => <option key={s} value={s} />)}</datalist>
        </label>
        <label className={label}>
          {t("card.number")}
          <Input value={form.codeValue} onChange={(e) => setForm({ ...form, codeValue: e.target.value })} maxLength={2000} readOnly={!draft.typed} autoComplete="off" className="font-normal read-only:bg-muted" />
        </label>
        {draft.typed && (
          <label className={label}>
            {t("card.type")}
            <NativeSelect value={codeType} className="font-normal" onChange={(e) => { setTypeChosen(true); setForm({ ...form, codeType: codeTypeSchema.parse(e.target.value) }); }}>
              {codeTypeSchema.options.map((c) => <option key={c} value={c}>{t(`codeType.${c}`)}</option>)}
            </NativeSelect>
            <span className="font-normal text-muted-foreground">{t("card.typeHint")}</span>
          </label>
        )}
        <fieldset>
          <legend className="mb-2 font-semibold">{t("card.color")}</legend>
          <div className="flex flex-wrap gap-2">
            {cardColors.map((c, i) => (
              <label key={c} className="relative">
                <input type="radio" name="color" aria-label={t("card.colorN", { n: i + 1 })} checked={form.color === c} onChange={() => setForm({ ...form, color: c })} className="peer absolute inset-0 size-full cursor-pointer opacity-0" />
                <span aria-hidden style={{ background: c }} className="block size-11 rounded-md border-4 border-card peer-checked:outline-3 peer-checked:outline-foreground peer-focus-visible:outline-3 peer-focus-visible:outline-ring" />
              </label>
            ))}
          </div>
        </fieldset>
        <p role="alert" className="font-semibold text-destructive empty:hidden">{problem && t(`card.problem.${problem}`)}</p>
        <Button type="submit" className="justify-self-start" disabled={pending}>{t("card.save")}</Button>
      </form>
    </>
  );
}
