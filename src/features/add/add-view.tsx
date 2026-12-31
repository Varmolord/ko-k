"use client";

import { BookOpen, Camera, Check, ChevronRight, CookingPot, LayoutGrid, Link2, ReceiptText, Refrigerator, ScanBarcode, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { findByCode, type CodeResult } from "@/app/pridat/actions";
import { Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useListSteps } from "@/components/use-list-steps";
import { useUserData } from "@/components/user-data";
import { QuickAdd } from "@/features/list/quick-add";
import { ProductSearch } from "@/features/products/product-search";
import { Scanner } from "@/features/wallet/scanner";
import { categoryFor } from "@/lib/art";
import { frequent, healthConflicts, isDisliked } from "@/lib/frequent";
import { purchaseHistory } from "@/lib/purchase-history";
import type { Category } from "@/lib/schemas";
import { itemKey } from "@/lib/shopping-list";
import { cn } from "@/lib/utils";
import { ProductShelf } from "@/features/products/product-shelf";
import { Departments } from "@/features/products/products-view";
import { ProductHit } from "./product-hit";

/** Základ, dokud člověk nemá vlastní zvyky: jídlo i drogerie. */
const basics = ["bread", "milk", "eggs", "butter", "apples", "coffee", "paper", "laundry", "yogurt", "water", "shampoo", "pasta"] as const;
const SHOWN = 8;
type Scan = "idle" | "camera" | "loading" | CodeResult;

export function AddView({ scan }: { scan: boolean }) {
  const t = useTranslations("add");
  const { ready } = useUserData();
  return (
    <div className="grid gap-6">
      <h1>{t("title")}</h1>
      {ready && <AddPanel scan={scan} />}
      {ready && <Departments />}
    </div>
  );
}

/**
 * Jedno místo pro přidání čehokoli: napsat, ťuknout, naskenovat, vyfotit, vložit odkaz nebo vybrat jídlo.
 * Je na stránce Přidat i v okně nad seznamem (`compact`).
 */
export function AddPanel({ scan: startScan = false, compact = false, store = null }: {
  scan?: boolean; compact?: boolean;
  /** Obchod, pro který se právě přidává. */
  store?: string | null;
}) {
  const t = useTranslations("add");
  const comfort = useTranslations("comfort");
  const user = useUserData();
  const { today, data: { items, profile, health } } = user;
  const steps = useListSteps(user);
  const history = useSyncExternalStore(purchaseHistory.subscribe, purchaseHistory.get, purchaseHistory.getServer);
  const [chosen, setChosen] = useState<string[]>([]);
  const [scan, setScan] = useState<Scan>(startScan ? "camera" : "idle");

  const onList = new Set(items.filter((i) => !i.done).map((i) => itemKey(i.name)));
  /** Co nesmí nebo nemá rád, nenabízíme ani z vlastní historie. */
  const allowed = ({ name }: { name: string }) => {
    const { allergens, diets } = healthConflicts(name, health);
    return allergens.length + diets.length === 0 && !isDisliked(name, profile.dislikes);
  };
  const mine = frequent(history, today).filter(allowed).slice(0, SHOWN);
  const extra = basics.map((id) => t(`basics.${id}`)).map((name) => ({ name, category: categoryFor(name) ?? "other" as Category }))
    .filter((b) => allowed(b) && !mine.some((m) => itemKey(m.name) === itemKey(b.name))).slice(0, SHOWN - mine.length);
  const offered = [...mine, ...extra];

  const add = (added: { name: string; category: Category }[]) => {
    steps.add(added.map(({ name, category }) => ({ name, category, quantity: 1, store })));
    setScan("idle");
  };
  const found = async ({ value }: { value: string }) => {
    setScan("loading");
    setScan(await findByCode(value).catch((): CodeResult => ({ ok: false, reason: "failed" })));
  };

  const tiles = (
    <section className="grid gap-3">
      <h2 className={compact ? "text-lg" : undefined}>{comfort(`frequent.${extra.length === 0 ? "mine" : mine.length ? "mixed" : "basics"}`)}</h2>
      <ul className={cn("grid grid-cols-4 gap-x-2 gap-y-4 ",
        !compact && "sm:grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]")}>
        {offered.map(({ name, category }) => {
          const have = onList.has(itemKey(name));
          const on = chosen.includes(name) || have;
          return (
            <li key={name}>
              <button
                type="button" aria-pressed={on} disabled={have} onClick={() => setChosen(on ? chosen.filter((n) => n !== name) : [...chosen, name])}
                className="group relative grid w-full justify-items-center gap-1.5 rounded-2xl text-center text-[0.9375rem] leading-tight font-semibold"
              >
                <Tile name={name} category={category} className="size-18 rounded-[22px] border-3 border-tile group-aria-pressed:border-primary sm:size-22" />
                <span className="line-clamp-2 w-full break-words">{name}</span>
                {on && <span aria-hidden className="absolute -top-1.5 left-1/2 ml-5 grid size-6.5 place-items-center rounded-full bg-primary text-primary-foreground sm:ml-7"><Check className="size-4" strokeWidth={3.5} /></span>}
                {have && <span className="sr-only">{t("have")}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {chosen.length > 0 && (
        <Button className="h-14 text-lg font-bold" onClick={() => { add(offered.filter((o) => chosen.includes(o.name))); setChosen([]); }}>{t("addCount", { count: chosen.length })}</Button>
      )}
    </section>
  );
  const ways = (
    <section className={cn("grid gap-3", !compact && "lg:row-span-2")}>
      <h2 className={compact ? "text-lg" : undefined}>{t("other")}</h2>
      <ul className={cn("grid rounded-lg py-1", compact ? "-mx-2" : "bg-card")}>
        <li><Link href="/produkty" className={wayClass}><Way icon={LayoutGrid} title={t("ways.products")} hint={t("ways.productsHint")} /></Link></li>
        <li><button type="button" className={wayClass} onClick={() => setScan("camera")}><Way icon={ScanBarcode} title={t("ways.scan")} hint={t("ways.scanHint")} /></button></li>
        <li><Link href="/nakoupit?foto=1" className={wayClass}><Way icon={Camera} title={t("ways.photo")} hint={t("ways.photoHint")} /></Link></li>
        <li><Link href="/uctenka" className={wayClass}><Way icon={ReceiptText} title={t("ways.receipt")} hint={t("ways.receiptHint")} /></Link></li>
        <li><Link href="/spiz" className={wayClass}><Way icon={Refrigerator} title={t("ways.pantry")} hint={t("ways.pantryHint")} /></Link></li>
        <li><Link href="/porovnavac" className={wayClass}><Way icon={Link2} title={t("ways.link")} hint={t("ways.linkHint")} /></Link></li>
        <li><Link href="/nakoupit" className={wayClass}><Way icon={CookingPot} title={t("ways.dish")} hint={t("ways.dishHint")} /></Link></li>
        <li><Link href="/recepty" className={wayClass}><Way icon={BookOpen} title={t("ways.recipes")} hint={t("ways.recipesHint")} /></Link></li>
        <li><Link href="/nakoupit?podle=chuti" className={wayClass}><Way icon={Sparkles} title={t("ways.craving")} hint={t("ways.cravingHint")} /></Link></li>
      </ul>
    </section>
  );

  return (
    <>
      <div className={cn("grid gap-6", !compact && "lg:grid-cols-[minmax(0,1fr)_18rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8 xl:grid-cols-[minmax(0,1fr)_22rem] xl:gap-x-10")}>
        <div className="grid min-w-0 gap-6">
          <div className="grid gap-3">
            <QuickAdd label={t("label")} placeholder={t("placeholder")} store={store} askCategory={compact} onAdd={(added) => { steps.add(added); setScan("idle"); }}>
              {(text, clear) => <ProductSearch query={text} onAdd={(name, category) => { add([{ name, category: category ?? "other" }]); clear(); }} />}
            </QuickAdd>
          </div>

          <div role="status" className="empty:hidden">
            {scan === "loading" && <p className="font-semibold">{t("scan.loading")}</p>}
            {typeof scan === "object" && !scan.ok && (
              <div className="grid justify-items-start gap-3 rounded-lg bg-card p-5">
                <p className="font-semibold">{t(`scan.${scan.reason}`)}</p>
                <Button variant="outline" onClick={() => setScan("camera")}><ScanBarcode aria-hidden />{t("scan.again")}</Button>
              </div>
            )}
          </div>
          {typeof scan === "object" && scan.ok && <ProductHit product={scan.product} onAdd={(name, category) => add([{ name, category: category ?? "other" }])} />}

          {!compact && tiles}
        </div>

        {ways}
        {compact ? tiles : <ProductShelf />}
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
    </>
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
