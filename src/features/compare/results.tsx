"use client";

import { Check, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { explain, type ExplanationFacts } from "@/app/porovnavac/actions";
import { Button } from "@/components/ui/button";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import { useDeals } from "@/components/use-deals";
import { useUserData } from "@/components/user-data";
import type { AiProblem } from "@/lib/ai";
import { toCompared } from "@/lib/compare-item";
import { prioritySchema, type CompareItem, type Priority } from "@/lib/schemas";
import { compare, criterionValues, prosAndCons } from "@/lib/scoring";
import { useConflicts, useItemFormat } from "./use-item-format";

const priorities = prioritySchema.options;

export function Results({ items: original }: { items: CompareItem[] }) {
  const { withDeal } = useDeals();
  const items = original.map(withDeal);
  const before = (item: CompareItem) => original.find((o) => o.key === item.key) ?? item;
  const t = useTranslations("compare");
  const format = useFormatter();
  const cells = useItemFormat();
  const conflictsOf = useConflicts();
  /** null = uživatel nic nevybral, počítáme se vším, co je u všech vyplněné. */
  const [chosen, setChosen] = useState<Priority[] | null>(null);

  // Produkt, který uživatel jíst nesmí, nemůže vyhrát.
  const eligible = items.filter((i) => conflictsOf(i).length === 0);
  const products = eligible.map(toCompared);
  const complete = priorities.filter((p) => products.length > 0 && criterionValues(products, p).every((v) => v !== null));
  const wanted = chosen ?? complete;
  const result = compare(products, wanted);
  const winners = eligible.filter((i) => result.winners.includes(i.key));
  const score = winners[0] ? result.scores[eligible.indexOf(winners[0])] : null;
  const list = (all: Priority[]) => format.list(all.map((p) => t(p).toLowerCase()));

  const facts = (): ExplanationFacts => ({
    priorities: result.counted, notCounted: result.skipped, winner: winners.map((w) => w.name),
    products: eligible.map((i) => ({
      name: i.name, ...(before(i).price !== i.price && { priceBeforeDiscount: cells.price(before(i)) }), score: result.scores[eligible.indexOf(i)] ?? null, price: cells.price(i), unitPrice: cells.unit(i),
      rating: cells.quality(i), composition: cells.composition(i), durability: cells.durability(i), warranty: cells.warranty(i), availability: cells.stock(i),
    })),
  });

  return (
    <section className="grid gap-8">
      <ChoiceGroup legend={t("priorities")} hint={t("prioritiesHint")}>
        {priorities.map((p) => (
          <Choice key={p} type="checkbox" checked={wanted.includes(p)} onChange={() => setChosen(wanted.includes(p) ? wanted.filter((x) => x !== p) : [...wanted, p])}>
            {t(p)}
          </Choice>
        ))}
      </ChoiceGroup>

      <div role="status" className="rounded-xl bg-hero px-6 py-5 text-hero-foreground">
        {winners.length > 0 ? (
          <>
            <p className="font-semibold">{t(winners.length > 1 ? "tie" : "winner")}</p>
            <p className="mt-1 font-display text-3xl leading-tight font-extrabold break-words">{format.list(winners.map((w) => w.name))}</p>
            <p className="mt-2">{t("reason", { score: score ?? 0, list: list(result.counted) })}</p>
          </>
        ) : (
          <>
            <p className="font-display text-2xl font-extrabold">{t("noWinner")}</p>
            <p className="mt-2">{t(eligible.length === 0 ? "noneSafe" : eligible.length < 2 ? "needSafe" : wanted.length === 0 && chosen ? "noPriority" : "noData")}</p>
          </>
        )}
        {winners.filter((w) => w.inStock === false).map((w) => (
          <p key={w.key} className="mt-1 font-semibold">{t("winnerSoldOut", { name: w.name })}</p>
        ))}
        {result.skipped.length > 0 && <p>{t("skipped", { list: list(result.skipped) })}</p>}
        {eligible.length < items.length && <p className="font-semibold">{t("excluded", { list: format.list(items.filter((i) => !eligible.includes(i)).map((i) => i.name)) })}</p>}
      </div>

      {winners.length > 0 && <WinnerActions key={JSON.stringify(facts())} winners={winners} facts={facts} />}

      <Table items={items} original={original} />

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => {
          const { pros, cons } = prosAndCons(items.map(toCompared), i.key, priorities);
          return (
            <li key={i.key} className="min-w-0 rounded-lg bg-card p-4">
              <h3 className="break-words">{i.name}</h3>
              {pros.length > 0 && <p className="mt-1 text-positive">{t("plus", { list: list(pros) })}</p>}
              {cons.length > 0 && <p className="mt-1 text-destructive">{t("minus", { list: list(cons) })}</p>}
              {pros.length + cons.length === 0 && <p className="mt-1 text-muted-foreground">{t("noDifference")}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function WinnerActions({ winners, facts }: { winners: CompareItem[]; facts: () => ExplanationFacts }) {
  const t = useTranslations();
  const [answer, setAnswer] = useState<{ text: string } | { problem: AiProblem } | "pending" | null>(null);
  const ask = async () => {
    setAnswer("pending");
    const result = await explain(facts()).catch(() => ({ ok: false as const, reason: "failed" as const }));
    setAnswer(result.ok ? { text: result.text } : { problem: result.reason });
  };
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-3">
        {winners.length === 1 && <AddToList item={winners[0]!} />}
        <Button variant="outline" disabled={answer === "pending"} onClick={ask}>{t(answer === "pending" ? "shop.working" : "compare.explain")}</Button>
      </div>
      <div role="status" className="max-w-prose empty:hidden">
        {answer && answer !== "pending" && ("text" in answer
          ? <><p className="text-lg">{answer.text}</p><p className="mt-1 text-muted-foreground">{t("compare.explainNote")}</p></>
          : <p className="font-semibold">{t(`shop.problem.${answer.problem}`)}</p>)}
      </div>
    </div>
  );
}

export function AddToList({ item }: { item: CompareItem }) {
  const t = useTranslations("rec");
  const { data, addItems } = useUserData();
  const name = item.name.slice(0, 80);
  const on = data.items.some((i) => i.name === name);
  return (
    <Button disabled={on} onClick={() => addItems([{ name, category: "other", quantity: 1, store: item.store, price: item.price }])}>
      {on ? <Check aria-hidden /> : <Plus aria-hidden />}
      {t(on ? "added" : "add")}
    </Button>
  );
}

function Table({ items, original }: { items: CompareItem[]; original: CompareItem[] }) {
  const t = useTranslations("compare");
  const cells = useItemFormat();
  const products = items.map(toCompared);
  /** Aspoň jeden produkt má slevu, u které jde ověřit, že platí. */
  const reduced = items.some((i) => i.price !== original.find((o) => o.key === i.key)!.price);
  const hasUnits = items.some((i) => i.price !== null && i.amount !== null);

  const isBest = (priority: Priority, index: number) => {
    const values = criterionValues(products, priority);
    const known = values.filter((v) => v !== null);
    return new Set(known).size > 1 && values[index] === (priority === "price" ? Math.min(...known) : Math.max(...known));
  };
  const values = (priority: Priority) => criterionValues(products, priority);
  type Row = { label: string; cell: (i: CompareItem) => string; best?: Priority; bar?: Priority; manual?: CompareItem["manual"][number] };
  const optional = (["quality", "composition", "durability", "warranty"] as const).filter((k) => products.some((p) => p[k] !== null));
  // Parametry od obchodu mají smysl jen tam, kde je uvádějí aspoň dva produkty.
  const extraNames = [...new Set(items.flatMap((i) => i.extra.map((e) => e.name)))]
    .filter((name) => items.filter((i) => i.extra.some((e) => e.name === name)).length > 1).slice(0, 12);
  const rows: Row[] = [
    ...(reduced ? [{ label: t("priceBefore"), cell: (i: CompareItem) => cells.price(original.find((o) => o.key === i.key)!), manual: "price" as const }] : []),
    { label: t(reduced ? "priceAfter" : "price"), cell: cells.price, best: hasUnits ? undefined : "price", manual: reduced ? undefined : "price" },
    ...(items.some((i) => i.amount) ? [{ label: t("size"), cell: cells.amount, manual: "amount" as const }] : []),
    ...(hasUnits ? [{ label: t("unitPrice"), cell: cells.unit, best: "price" as const }] : []),
    ...(items.some((i) => i.inStock !== null) ? [{ label: t("stock"), cell: cells.stock }] : []),
    ...optional.map((k) => ({ label: t(k), cell: cells[k], best: k, bar: k, manual: k })),
    ...extraNames.map((name) => ({ label: name, cell: (i: CompareItem) => i.extra.find((e) => e.name === name)?.value ?? t("unknown") })),
    { label: t("sourceLabel"), cell: cells.source },
    { label: t("loaded"), cell: cells.loaded },
  ];

  return (
    <div role="region" aria-label={t("table")} tabIndex={0} className="relative overflow-x-auto rounded-lg bg-card px-4 py-2">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{t("table")}</caption>
        <thead>
          <tr className="border-b-2 align-bottom">
            <th scope="col" className="py-2 pr-4 font-normal text-muted-foreground">{t("parameter")}</th>
            {items.map((i) => <th key={i.key} scope="col" className="min-w-36 px-3 py-3 font-display text-lg leading-tight font-bold">{i.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b align-top last:border-b-0">
              <th scope="row" className="py-2.5 pr-4 font-normal text-muted-foreground">{row.label}</th>
              {items.map((item, index) => {
                const best = row.best !== undefined && isBest(row.best, index);
                return (
                  <td key={item.key} className="px-3 py-2.5">
                    {best ? <strong>{row.cell(item)}</strong> : row.cell(item)}
                    {row.bar && <Bar value={values(row.bar)[index]!} max={row.bar === "quality" || row.bar === "composition" ? 100 : Math.max(...values(row.bar).map((v) => v ?? 0))} best={best} />}
                    {best && <span className="block text-sm font-semibold text-positive">{t("best")}</span>}
                    {row.manual && item.source !== "manual" && item.manual.includes(row.manual) && (
                      <span className="block text-sm text-muted-foreground">{t("byHand")}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Délka odpovídá hodnotě v buňce. Čtečka má číslo, pruh přeskočí. */
function Bar({ value, max, best }: { value: number | null; max: number; best: boolean }) {
  if (value === null || max <= 0) return null;
  return (
    <span aria-hidden className="mt-1.5 block h-2.5 max-w-48 overflow-hidden rounded-full bg-background">
      <span className={`block h-full rounded-full ${best ? "bg-primary" : "bg-input/60"}`} style={{ width: `${(value / max) * 100}%` }} />
    </span>
  );
}
