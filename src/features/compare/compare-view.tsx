"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { useSampleState } from "@/components/sample-state";
import { Choice, ChoiceGroup } from "@/components/ui/choice";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMoney } from "@/components/use-money";
import { sampleComparisons, type ComparedSet } from "@/data/samples";
import { unitPrice } from "@/lib/pricing";
import { prioritySchema, type ComparedProduct, type Priority } from "@/lib/schemas";
import { compare, criterionValues, findAlternatives, prosAndCons } from "@/lib/scoring";

const priorities = prioritySchema.options;
const MAX = 5;

export function CompareView() {
  const t = useTranslations("compare");
  const [setId, setSetId] = useState<ComparedSet["id"]>("oat");
  const set = sampleComparisons.find((s) => s.id === setId)!;

  return (
    <div className="grid gap-8">
      <h1>{t("title")}</h1>
      <p className="max-w-prose text-muted-foreground">{t("soon")}</p>
      <ChoiceGroup legend={t("set")}>
        {sampleComparisons.map((s) => (
          <Choice key={s.id} type="radio" name="set" checked={s.id === setId} onChange={() => setSetId(s.id)}>
            {t(s.id)}
          </Choice>
        ))}
      </ChoiceGroup>
      <Tabs defaultValue="compare" className="gap-8">
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="compare">{t("modeB")}</TabsTrigger>
          <TabsTrigger value="better">{t("modeA")}</TabsTrigger>
        </TabsList>
        <TabsContent value="compare"><CompareMode key={set.id} set={set} /></TabsContent>
        <TabsContent value="better"><BetterMode key={set.id} set={set} /></TabsContent>
      </Tabs>
    </div>
  );
}

function useProductName() {
  const t = useTranslations("samples.compared");
  return (p: ComparedProduct) => t(p.id);
}

function CompareMode({ set }: { set: ComparedSet }) {
  const t = useTranslations("compare");
  const format = useFormatter();
  const name = useProductName();
  const [picked, setPicked] = useState(() => set.products.slice(0, 3).map((p) => p.id));
  const [wanted, setWanted] = useState<Priority[]>(["price", "quality"]);

  const products = set.products.filter((p) => picked.includes(p.id));
  const result = compare(products, wanted);
  const winners = products.filter((p) => result.winners.includes(p.id));
  const score = winners[0] ? result.scores[products.indexOf(winners[0])] : null;
  const list = (items: Priority[]) => format.list(items.map((p) => t(p).toLowerCase()));

  const toggle = <T,>(all: T[], value: T) => (all.includes(value) ? all.filter((v) => v !== value) : [...all, value]);

  return (
    <div className="grid gap-8">
      <ChoiceGroup legend={t("pick")} hint={t("pickHint")}>
        {set.products.map((p) => (
          <Choice
            key={p.id}
            type="checkbox"
            checked={picked.includes(p.id)}
            disabled={!picked.includes(p.id) && picked.length >= MAX}
            onChange={() => setPicked(toggle(picked, p.id))}
          >
            {name(p)}
          </Choice>
        ))}
      </ChoiceGroup>
      <ChoiceGroup legend={t("priorities")}>
        {priorities.map((p) => (
          <Choice key={p} type="checkbox" checked={wanted.includes(p)} onChange={() => setWanted(toggle(wanted, p))}>
            {t(p)}
          </Choice>
        ))}
      </ChoiceGroup>

      <div role="status" className="rounded-sm bg-paper-sale px-5 py-4 text-paper-ink">
        {winners.length > 0 ? (
          <>
            <p className="font-semibold">{t(winners.length > 1 ? "tie" : "winner")}</p>
            <p className="font-label text-5xl leading-none font-extrabold">{format.list(winners.map(name))}</p>
            <p className="mt-2">{t("reason", { score: score ?? 0, list: list(result.counted) })}</p>
          </>
        ) : (
          <>
            <p className="font-label text-4xl leading-none font-extrabold">{t("noWinner")}</p>
            <p className="mt-2">
              {t(products.length < 2 ? "needTwo" : wanted.length === 0 ? "noPriority" : "noData")}
            </p>
          </>
        )}
        {result.skipped.length > 0 && <p>{t("skipped", { list: list(result.skipped) })}</p>}
      </div>

      {products.length > 0 && <CompareTable set={set} products={products} />}

      {products.length > 1 && (
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {products.map((p) => {
            const { pros, cons } = prosAndCons(products, p.id, priorities);
            return (
              <li key={p.id} className="border-t py-4">
                <h3>{name(p)}</h3>
                {pros.length > 0 && <p className="mt-1 text-positive">{t("plus", { list: list(pros) })}</p>}
                {cons.length > 0 && <p className="mt-1 text-destructive">{t("minus", { list: list(cons) })}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function useCells(set: ComparedSet) {
  const t = useTranslations();
  const money = useMoney();
  const unknown = t("common.unknown");
  return {
    price: (p: ComparedProduct) => (p.price === null ? unknown : money(p.price)),
    unit: (p: ComparedProduct) => {
      const u = unitPrice(p.price, p.amount);
      if (!u) return unknown;
      return t(u.per === "kg" ? "common.perKg" : "common.perL", { price: money(Math.round(u.value * 100) / 100) });
    },
    quality: (p: ComparedProduct) => (p.quality === null ? unknown : t("compare.qualityUnit", { value: p.quality })),
    composition: (p: ComparedProduct) =>
      p.composition === null ? unknown : t("compare.qualityUnit", { value: p.composition }),
    durability: (p: ComparedProduct) =>
      p.durability === null ? unknown : t(`compare.${set.durabilityUnit}`, { value: p.durability }),
    warranty: (p: ComparedProduct) => (p.warranty === null ? unknown : t("compare.months", { value: p.warranty })),
  };
}

function CompareTable({ set, products }: { set: ComparedSet; products: ComparedProduct[] }) {
  const t = useTranslations("compare");
  const format = useFormatter();
  const name = useProductName();
  const cells = useCells(set);
  const { today } = useSampleState();
  const hasUnits = products.some((p) => p.amount !== null);

  const isBest = (priority: Priority, index: number) => {
    const values = criterionValues(products, priority);
    const known = values.filter((v) => v !== null);
    if (new Set(known).size < 2) return false;
    return values[index] === (priority === "price" ? Math.min(...known) : Math.max(...known));
  };
  const rows: { label: string; cell: (p: ComparedProduct) => string; best?: Priority }[] = [
    { label: t("price"), cell: cells.price, best: hasUnits ? undefined : "price" },
    ...(hasUnits ? [{ label: t("unitPrice"), cell: cells.unit, best: "price" as const }] : []),
    ...(["quality", "composition", "durability", "warranty"] as const).map((k) => ({ label: t(k), cell: cells[k], best: k })),
    { label: t("source"), cell: () => t("sourceValue") },
    { label: t("loaded"), cell: () => format.dateTime(new Date(`${today}T12:00:00Z`), { dateStyle: "medium" }) },
  ];

  return (
    <div role="region" aria-label={t("table")} tabIndex={0} className="relative -mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{t("table")}</caption>
        <thead>
          <tr className="border-b-4 border-rail">
            <th scope="col" className="py-2 pr-4 font-normal text-muted-foreground">{t("parameter")}</th>
            {products.map((p) => (
              <th key={p.id} scope="col" className="font-label min-w-32 px-3 py-2 text-2xl leading-none font-bold">
                {name(p)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b align-top">
              <th scope="row" className="py-2.5 pr-4 font-normal text-muted-foreground">{row.label}</th>
              {products.map((p, i) => (
                <td key={p.id} className="px-3 py-2.5">
                  {row.best && isBest(row.best, i) ? (
                    <strong>
                      {row.cell(p)} <span className="block text-sm text-positive">{t("best")}</span>
                    </strong>
                  ) : (
                    row.cell(p)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BetterMode({ set }: { set: ComparedSet }) {
  const t = useTranslations("compare");
  const name = useProductName();
  const cells = useCells(set);
  const [baseId, setBaseId] = useState(set.products[0]!.id);
  const found = findAlternatives(set.products, baseId);
  const empty = { cheaper: "noneCheaper", better: "noneBetter", value: "noneValue" } as const;

  return (
    <div className="grid gap-8">
      <ChoiceGroup legend={t("base")}>
        {set.products.map((p) => (
          <Choice key={p.id} type="radio" name="base" checked={p.id === baseId} onChange={() => setBaseId(p.id)}>
            {name(p)}
          </Choice>
        ))}
      </ChoiceGroup>
      <dl className="grid border-t" aria-live="polite">
        {(["cheaper", "better", "value"] as const).map((kind) => {
          const p = found[kind];
          return (
            <div key={kind} className="grid gap-1 border-b py-5 sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="font-semibold">{t(kind)}</dt>
              {p ? (
                <dd>
                  <p className="font-label text-4xl leading-none font-bold">{name(p)}</p>
                  <p className="mt-1.5">
                    {t("price")}: {cells.price(p)}
                    {p.amount && ` (${cells.unit(p)})`}, {t("quality").toLowerCase()}: {cells.quality(p)}
                  </p>
                </dd>
              ) : (
                <dd className="text-muted-foreground">{t(empty[kind])}</dd>
              )}
            </div>
          );
        })}
      </dl>
    </div>
  );
}
