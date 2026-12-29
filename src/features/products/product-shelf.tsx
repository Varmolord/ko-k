"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Tile } from "@/components/art";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { useListSteps } from "@/components/use-list-steps";
import { useUserData } from "@/components/user-data";
import { isFoodGoal } from "@/lib/goals";
import { shelves } from "@/lib/shelves";
import { CatalogList } from "./catalog-list";
import { SourceNote } from "./source-note";
import { useCatalog } from "./use-catalog";

const EVERY = 7000;
const calm = "(prefers-reduced-motion: reduce)";
const onCalm = (notify: () => void) => {
  const query = window.matchMedia(calm);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

/**
 * Regál se skutečnými výrobky. Kategorie se samy střídají, dokud na regál člověk nesáhne: pod myší a při ovládání
 * z klávesnice čeká, po výběru nebo posunutí prstem zůstane stát. Kdo má v systému omezený pohyb, tomu se nestřídá.
 */
export function ProductShelf() {
  const t = useTranslations("product.shelf");
  const user = useUserData();
  const steps = useListSteps(user);
  const goalName = useTranslations("profile.goal");
  const format = useFormatter();
  const goals = user.data.profile.goals.filter(isFoodGoal);
  const still = useSyncExternalStore(onCalm, () => window.matchMedia(calm).matches, () => true);
  const [at, setAt] = useState(0);
  /** null = člověk si zatím nevybral. */
  const [playing, setPlaying] = useState<boolean | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  /** Výrobky se načtou, až když se k regálu někdo dostane. */
  const [seen, setSeen] = useState(false);
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const shelf = shelves[at]!;
  const { products, status } = useCatalog({ regal: seen ? shelf.id : undefined });
  const runs = playing ?? !still;
  const moving = runs && visible && !hovered && !focused && status !== "loading";

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => {
      setVisible(entry!.isIntersecting);
      if (entry!.isIntersecting) setSeen(true);
    }, { rootMargin: "80px" });
    watch.observe(section.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(() => { if (!document.hidden) setAt((n) => (n + 1) % shelves.length); }, EVERY);
    return () => clearTimeout(timer);
  }, [moving, at]);
  useEffect(() => {
    track.current?.scrollTo({ left: 0 });
  }, [products]);

  const slide = (way: 1 | -1) => {
    setPlaying(false);
    track.current?.scrollBy({ left: way * track.current.clientWidth * 0.8, behavior: still ? "auto" : "smooth" });
  };
  // Bez katalogu je lepší nic než prázdný regál.
  if (seen && status === "failed" && !products.length) return null;
  return (
    <section
      ref={section} aria-label={t("title")} className="grid min-w-0 content-start gap-4"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)} onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><h2>{t("title")}</h2>{goals.length > 0 && <p className="text-muted-foreground">{t("byGoal", { list: format.list(goals.map((g) => goalName(g))) })}</p>}</div>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" aria-label={t(runs ? "pause" : "play")} onClick={() => setPlaying(!runs)}>{runs ? <Pause aria-hidden /> : <Play aria-hidden />}</Button>
          <Button variant="ghost" size="icon" className="max-lg:hidden" aria-label={t("back")} onClick={() => slide(-1)}><ChevronLeft aria-hidden /></Button>
          <Button variant="ghost" size="icon" className="max-lg:hidden" aria-label={t("forward")} onClick={() => slide(1)}><ChevronRight aria-hidden /></Button>
        </div>
      </div>
      <fieldset className="-mx-4 min-w-0 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-1">
        <legend className="sr-only">{t("pick")}</legend>
        <div className="flex gap-2 *:max-w-none *:shrink-0 lg:flex-wrap">
          {shelves.map((s, i) => (
            <Choice key={s.id} type="radio" name="regal" checked={i === at} onChange={() => { setAt(i); setPlaying(false); }}>
              <Tile name={s.art} category={s.department} className="mr-2 -ml-2.5 size-8 rounded-full" />{t(`names.${s.id}`)}
            </Choice>
          ))}
        </div>
      </fieldset>
      <div className="min-h-58 min-w-0" onPointerDown={(e) => e.pointerType !== "mouse" && setPlaying(false)}>
        {products.length > 0
          ? <div key={products[0]!.code} className="motion-safe:animate-in motion-safe:duration-500 motion-safe:fade-in"><CatalogList products={products} layout="shelf" ref={track} onAdd={(name, category) => steps.add([{ name, category, quantity: 1, store: null }])} /></div>
          : <p className="text-muted-foreground">{t("loading")}</p>}
      </div>
      <Link href={`/produkty?oddeleni=${shelf.department}`} className="inline-flex min-h-11 items-center gap-1 justify-self-start font-semibold text-primary">{t("all")}<ChevronRight className="size-5" aria-hidden /></Link>
      {products.length > 0 && <SourceNote db="food" prices />}
    </section>
  );
}
