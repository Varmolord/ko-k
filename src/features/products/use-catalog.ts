import { useEffect, useState } from "react";
import { useUserData } from "@/components/user-data";
import { brandFor, isChosenBrand, isFoodGoal } from "@/lib/goals";
import type { CatalogReply } from "@/app/api/produkty/route";

const cache = new Map<string, CatalogReply>();
const MAX = 60;

async function load(url: string, signal?: AbortSignal): Promise<CatalogReply> {
  const known = cache.get(url);
  if (known) return known;
  const response = await fetch(url, { signal });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(String(response.status));
  }
  const reply = (await response.json()) as CatalogReply;
  if (cache.size >= MAX) cache.delete(cache.keys().next().value!);
  cache.set(url, reply);
  return reply;
}

type State = { url: string | null; products: CatalogReply["products"]; more: boolean; /** Kolik výrobků už přišlo z hlavního dotazu. */ from: number; status: "loading" | "ready" | "failed" };
const nothing: State = { url: null, products: [], more: false, from: 0, status: "ready" };

/**
 * Výrobky z katalogu. Při psaní chvíli počká a starší dotaz zruší. Než přijde odpověď, nechá předchozí výsledky,
 * ať nabídka pod prstem neproblikává.
 * Pořadí se řídí cíli z profilu a výrobky od značky, kterou si člověk k hledané věci vybral, jdou první.
 */
export function useCatalog(params: { regal?: string; q?: string; oddeleni?: string; druh?: number | null }) {
  const { data: { profile: { goals, brands } } } = useUserData();
  const cil = goals.filter(isFoodGoal).sort().join();
  const brand = params.q ? brandFor(params.q, brands) : null;
  const search = new URLSearchParams(Object.entries({ ...params, cil }).flatMap(([k, v]) => (v === undefined || v === null || v === "" ? [] : [[k, String(v)]])));
  const url = params.regal || params.oddeleni || (params.q?.length ?? 0) >= 2 ? `/api/produkty?${search}` : null;
  const brandUrl = url && brand ? `/api/produkty?${new URLSearchParams({ q: `${params.q} ${brand}`.slice(0, 80) })}` : null;
  const [state, setState] = useState<State>(nothing);

  useEffect(() => {
    if (!url) return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      Promise.all([load(url, stop.signal), brandUrl ? load(brandUrl, stop.signal).catch(() => null) : null]).then(([reply, own]) => {
          const first = own?.products.filter((p) => isChosenBrand(p, brands)).slice(0, 6) ?? [];
          setState({ url, products: [...first, ...reply.products.filter((p) => !first.some((f) => f.code === p.code))], more: reply.more, from: reply.products.length, status: "ready" });
        })
        .catch(() => { if (!stop.signal.aborted) setState({ url, products: [], more: false, from: 0, status: "failed" }); });
    }, cache.has(url) || !params.q ? 0 : 180);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [url, brandUrl, brands, params.q]);

  const loadMore = async () => {
    if (!url) return;
    const reply = await load(`${url}&od=${state.from}`).catch(() => null);
    setState((now) => (now.url !== url ? now : reply ? { ...now, products: [...now.products, ...reply.products.filter((p) => !now.products.some((x) => x.code === p.code))], from: now.from + reply.products.length, more: reply.more } : { ...now, more: false }));
  };
  if (!url) return { ...nothing, loadMore };
  return { ...state, status: state.url === url ? state.status : "loading" as const, loadMore };
}
