"use client";

import { Ban, Check, Plus, ShieldAlert, ThumbsDown, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { CravingPicker } from "@/components/craving-picker";
import { Package } from "@/components/shelf/package";
import { PriceLabel } from "@/components/shelf/price-label";
import { Button } from "@/components/ui/button";
import { useFoodLabel } from "@/components/use-food-label";
import { useUserData } from "@/components/user-data";
import { sampleProducts } from "@/data/samples";
import { normalizeText, recommend, type Recommendation } from "@/lib/matching";
import type { Craving } from "@/lib/schemas";

type Feedback = "like" | "dislike" | "never";

export function RecommendationsView({ craving, query }: { craving: Craving | null; query: string }) {
  const t = useTranslations();
  const format = useFormatter();
  const [feedback, setFeedback] = useState<Record<string, Feedback | undefined>>({});
  const [lastRemoved, setLastRemoved] = useState<string | null>(null);

  const { ready, data: { profile, health } } = useUserData();
  const needle = normalizeText(query);
  const matching = needle
    ? sampleProducts.filter((p) => normalizeText(t(`samples.products.${p.id}.name`)).includes(needle))
    : sampleProducts;
  const { items, hidden } = recommend(matching, profile, health, craving);
  const visible = items.filter((r) => feedback[r.product.id] !== "never");
  const hiddenBy = [
    ...new Set(hidden.flatMap((h) => [...h.allergens.map((a) => t(`allergens.${a}`)), ...h.diets.map((d) => t(`diets.${d}`))])),
  ];

  const rate = (id: string, value: Feedback) => {
    setFeedback((all) => ({ ...all, [id]: all[id] === value ? undefined : value }));
    setLastRemoved(value === "never" ? id : null);
  };

  return (
    <div className="grid gap-8">
      <h1>{t("rec.title")}</h1>
      <div className="grid gap-4">
        <CravingPicker selected={craving} query={query} />
        <p className="max-w-prose text-muted-foreground">{t("rec.hint")}</p>
      </div>

      {ready && !profile.onboardedAt && (
        <p className="max-w-prose">
          {t("rec.noProfile")}{" "}
          <Link href="/pruvodce" className="font-semibold text-primary underline underline-offset-4">{t("home.guideLink")}</Link>
        </p>
      )}

      {query && (
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <h2 className="min-w-0 break-words">{t("rec.resultsFor", { query })}</h2>
          <Link href="/doporuceni" className="font-semibold text-primary underline underline-offset-4">
            {t("rec.clear")}
          </Link>
        </div>
      )}

      {ready && hidden.length > 0 && (
        <p className="flex items-start gap-2 font-semibold">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          {t("rec.hidden", {
            count: hidden.length,
            reasons: format.list(hiddenBy),
          })}
        </p>
      )}

      <div role="status">
        {lastRemoved && (
          <p className="flex flex-wrap items-center gap-3 rounded-md bg-secondary px-4 py-2">
            {t("rec.removed", { name: t(`samples.products.${lastRemoved}.name`) })}
            <Button size="sm" variant="outline" onClick={() => rate(lastRemoved, "never")}>
              {t("common.undo")}
            </Button>
          </p>
        )}
      </div>

      {!ready ? null : visible.length === 0 ? (
        <div className="grid justify-items-start gap-3">
          <h2>{t("rec.emptyTitle")}</h2>
          <p>{t("rec.empty")}</p>
          <Button asChild variant="outline"><Link href="/doporuceni">{t("rec.showAll")}</Link></Button>
        </div>
      ) : (
        <ul className="border-t">
          {visible.map((r) => (
            <Item key={r.product.id} item={r} feedback={feedback[r.product.id]} onRate={rate} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Item({ item, feedback, onRate }: {
  item: Recommendation;
  feedback: Feedback | undefined;
  onRate: (id: string, value: Feedback) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const { data: { items }, addItem } = useUserData();
  const food = useFoodLabel();
  const { product, liked, tastes, disliked, allergensUnknown, dietUnknown } = item;
  const name = t(`samples.products.${product.id}.name`);
  const onList = items.some((i) => i.name === name);
  const allergens = product.allergens ?? [];

  return (
    <li className="grid grid-cols-[5.5rem_1fr] gap-x-4 gap-y-4 border-b py-6 sm:grid-cols-[7rem_1fr_9rem] sm:gap-x-6">
      <Package pack={product.pack} className="mx-auto h-28 w-auto self-start sm:h-32" />
      <div className="grid content-start gap-1.5">
        <p className="text-muted-foreground">{t(`categories.${product.category}`)}</p>
        <h3 className="text-[1.75rem]">{name}</h3>
        <p className="max-w-prose">{t(`samples.products.${product.id}.description`)}</p>
        {(liked.length > 0 || tastes.length > 0) && (
          <p className="font-semibold text-positive">
            {liked.length > 0 && t("rec.liked", { list: format.list(liked.map(food.ingredient)) })}{" "}
            {tastes.length > 0 && t("rec.tastes", { list: format.list(tastes.map((x) => t(`tastes.${x}`).toLowerCase())) })}
          </p>
        )}
        {disliked.length > 0 && (
          <p className="font-semibold text-destructive">
            {t("rec.disliked", { list: format.list(disliked.map(food.ingredient)) })}
          </p>
        )}
        {allergensUnknown || dietUnknown ? (
          <p className="font-semibold text-destructive">{t("rec.unverified")}</p>
        ) : (
          <p className="text-muted-foreground">
            {allergens.length
              ? t("rec.contains", { list: format.list(allergens.map((a) => t(`allergens.${a}`))) })
              : t("rec.noAllergens")}
          </p>
        )}
        <p className="text-muted-foreground">{t("rec.search", { term: t(`samples.products.${product.id}.term`) })}</p>
      </div>
      <PriceLabel product={product} className="col-start-2 w-36 self-start border sm:col-start-3 sm:row-start-1" />
      <div className="col-span-full flex flex-wrap gap-2 sm:col-span-2 sm:col-start-2">
        <Button
          size="sm"
          className="h-11"
          disabled={onList}
          onClick={() => addItem({ name, category: product.category, quantity: 1, store: product.store })}
        >
          {onList ? <Check aria-hidden /> : <Plus aria-hidden />}
          {t(onList ? "rec.added" : "rec.add")}
        </Button>
        {([["like", ThumbsUp], ["dislike", ThumbsDown]] as const).map(([value, Icon]) => (
          <Button
            key={value}
            size="sm"
            variant="outline"
            className="h-11 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            aria-pressed={feedback === value}
            onClick={() => onRate(product.id, value)}
          >
            <Icon aria-hidden />
            {t(`rec.${value}`)}
          </Button>
        ))}
        <Button size="sm" variant="ghost" className="h-11" onClick={() => onRate(product.id, "never")}>
          <Ban aria-hidden />
          {t("rec.never")}
        </Button>
      </div>
    </li>
  );
}
