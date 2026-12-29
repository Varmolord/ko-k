import { useEffect, useState } from "react";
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

type State = { url: string | null; products: CatalogReply["products"]; more: boolean; status: "loading" | "ready" | "failed" };
const nothing: State = { url: null, products: [], more: false, status: "ready" };

/**
 * Výrobky z katalogu. Při psaní chvíli počká a starší dotaz zruší. Než přijde odpověď, nechá předchozí výsledky,
 * ať nabídka pod prstem neproblikává.
 */
export function useCatalog(params: { regal?: string; q?: string; oddeleni?: string; druh?: number | null }) {
  const search = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v === undefined || v === null || v === "" ? [] : [[k, String(v)]])));
  const url = params.regal || params.oddeleni || (params.q?.length ?? 0) >= 2 ? `/api/produkty?${search}` : null;
  const [state, setState] = useState<State>(nothing);

  useEffect(() => {
    if (!url) return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      load(url, stop.signal).then((reply) => setState({ url, ...reply, status: "ready" }))
        .catch(() => { if (!stop.signal.aborted) setState({ url, products: [], more: false, status: "failed" }); });
    }, cache.has(url) || !params.q ? 0 : 180);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [url, params.q]);

  const loadMore = async () => {
    if (!url) return;
    const reply = await load(`${url}&od=${state.products.length}`).catch(() => null);
    setState((now) => (now.url !== url ? now : reply ? { ...now, products: [...now.products, ...reply.products.filter((p) => !now.products.some((x) => x.code === p.code))], more: reply.more } : { ...now, more: false }));
  };
  if (!url) return { ...nothing, loadMore };
  return { ...state, status: state.url === url ? state.status : "loading" as const, loadMore };
}
