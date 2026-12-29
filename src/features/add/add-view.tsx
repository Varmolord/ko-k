"use client";

import { Check, ChevronRight, CookingPot, Link2, ScanBarcode, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { findByCode, type CodeResult } from "@/app/pridat/actions";
import { Art } from "@/components/art";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import { Scanner } from "@/features/wallet/scanner";
import { allergensInText, dietConflicts } from "@/lib/allergens";
import { artFor, categoryFor } from "@/lib/art";
import { normalizeText } from "@/lib/text";
import { ProductHit } from "./product-hit";

const basics = ["bread", "milk", "eggs", "yogurt", "butter", "apples", "coffee", "water", "paper", "laundry", "shampoo", "pasta"] as const;
const SHOWN = 8;
type Scan = "idle" | "camera" | "loading" | CodeResult;

/** Jedno místo pro přidání čehokoli: napsat, ťuknout, naskenovat, vložit odkaz nebo vybrat jídlo. */
export function AddView({ scan: startScan }: { scan: boolean }) {
  const t = useTranslations("add");
  const { ready, addItem, data: { items, profile, health } } = useUserData();
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [scan, setScan] = useState<Scan>(startScan ? "camera" : "idle");

  if (!ready) return <h1>{t("title")}</h1>;

  const disliked = new Set(profile.dislikes.map((d) => normalizeText(d.label)));
  const onList = new Set(items.filter((i) => !i.done).map((i) => normalizeText(i.name)));
  /** Co nesmí nebo nemá rád, nenabízíme ani tady. */
  const offered = basics.map((id) => t(`basics.${id}`)).filter((name) => {
    const contains = allergensInText(name);
    return !disliked.has(normalizeText(name)) && !contains.some((a) => health?.allergies.includes(a)) && !dietConflicts(name, contains).some((d) => health?.diets.includes(d));
  }).slice(0, SHOWN);

  const add = (names: string[], category?: ReturnType<typeof categoryFor>) => {
    for (const name of names) addItem({ name, category: category ?? categoryFor(name) ?? "other", quantity: 1, store: null });
    setAdded(names);
    setScan("idle");
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    add([text.trim()]);
    setText("");
  };
  const found = async ({ value }: { value: string }) => {
    setScan("loading");
    setScan(await findByCode(value).catch((): CodeResult => ({ ok: false, reason: "failed" })));
  };

  return (
    <div className="grid gap-6">
      <h1>{t("title")}</h1>
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-x-10">
        <div className="grid gap-6">
          <form onSubmit={submit} className="relative">
            <Input value={text} onChange={(e) => setText(e.target.value)} aria-label={t("label")} placeholder={t("placeholder")} maxLength={80} required autoComplete="off" className="h-15 pr-32 text-lg" />
            <Button type="submit" className="absolute top-2 right-2 h-11">{t("submit")}</Button>
          </form>

          <div role="status" className="empty:hidden">
            {added.length > 0 && (
              <p className="flex flex-wrap items-center gap-x-3 rounded-md bg-secondary px-5 py-2.5 font-semibold">
                <Check className="size-5 text-positive" strokeWidth={3} aria-hidden />
                <span className="min-w-0 break-words">{added.length === 1 ? t("addedOne", { name: added[0]! }) : t("addedMany", { count: added.length })}</span>
                <Link href="/seznam" className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">{t("openList")}</Link>
              </p>
            )}
            {scan === "loading" && <p className="font-semibold">{t("scan.loading")}</p>}
            {typeof scan === "object" && !scan.ok && (
              <div className="grid justify-items-start gap-3 rounded-lg bg-card p-5">
                <p className="font-semibold">{t(`scan.${scan.reason}`)}</p>
                <Button variant="outline" onClick={() => setScan("camera")}><ScanBarcode aria-hidden />{t("scan.again")}</Button>
              </div>
            )}
          </div>
          {typeof scan === "object" && scan.ok && <ProductHit product={scan.product} onAdd={(name, category) => add([name], category)} />}

          <section className="grid gap-3">
            <h2>{t("basicsTitle")}</h2>
            <ul className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]">
              {offered.map((name) => {
                const have = onList.has(normalizeText(name));
                const on = chosen.includes(name) || have;
                const art = artFor(name);
                return (
                  <li key={name}>
                    <button
                      type="button" aria-pressed={on} disabled={have} onClick={() => setChosen(on ? chosen.filter((n) => n !== name) : [...chosen, name])}
                      className="group relative grid w-full justify-items-center gap-1.5 rounded-2xl text-center text-[0.9375rem] leading-tight font-semibold"
                    >
                      <span className="grid size-18 place-items-center rounded-[22px] border-3 border-tile bg-tile group-aria-pressed:border-primary sm:size-22">
                        {art && <Art name={art} className="size-12 sm:size-15" />}
                      </span>
                      {name}
                      {on && <span aria-hidden className="absolute -top-1.5 left-1/2 ml-5 grid size-6.5 place-items-center rounded-full bg-primary text-primary-foreground sm:ml-7"><Check className="size-4" strokeWidth={3.5} /></span>}
                      {have && <span className="sr-only">{t("have")}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            {chosen.length > 0 && (
              <Button className="h-14 text-lg font-bold" onClick={() => { add(chosen); setChosen([]); }}>{t("addCount", { count: chosen.length })}</Button>
            )}
          </section>
        </div>

        <section className="grid gap-3">
          <h2>{t("other")}</h2>
          <ul className="grid rounded-lg bg-card py-1">
            <li><button type="button" className={wayClass} onClick={() => setScan("camera")}><Way icon={ScanBarcode} title={t("ways.scan")} hint={t("ways.scanHint")} /></button></li>
            <li><Link href="/porovnavac" className={wayClass}><Way icon={Link2} title={t("ways.link")} hint={t("ways.linkHint")} /></Link></li>
            <li><Link href="/nakoupit" className={wayClass}><Way icon={CookingPot} title={t("ways.dish")} hint={t("ways.dishHint")} /></Link></li>
            <li><Link href="/nakoupit?podle=chuti" className={wayClass}><Way icon={Sparkles} title={t("ways.craving")} hint={t("ways.cravingHint")} /></Link></li>
          </ul>
        </section>
      </div>

      {scan === "camera" && (
        <Dialog open onOpenChange={(open) => !open && setScan("idle")}>
          <DialogContent closeLabel={t("close")}>
            <DialogHeader className="pr-14 text-left">
              <DialogTitle className="text-2xl font-bold">{t("ways.scan")}</DialogTitle>
              <DialogDescription className="text-base">{t("scan.hint")}</DialogDescription>
            </DialogHeader>
            <Scanner onCode={found} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

const wayClass = "flex min-h-18 w-full items-center gap-4 rounded-lg px-4 py-2.5 text-left hover:bg-accent";

function Way({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <>
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-secondary text-primary"><Icon className="size-6" aria-hidden /></span>
      <span className="min-w-0 flex-1"><strong className="block">{title}</strong><span className="text-[0.9375rem] text-muted-foreground">{hint}</span></span>
      <ChevronRight className="size-5.5 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />
    </>
  );
}
