import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { catalog, type CatalogProduct } from "@/lib/catalog";
import { withinRate } from "@/lib/rate-limit";
import { categorySchema } from "@/lib/schemas";
import { withSharedPrices } from "@/lib/shared-prices";

const query = z.object({
  q: z.string().trim().max(80).catch(""),
  oddeleni: categorySchema.nullable().catch(null),
  druh: z.coerce.number().int().min(0).max(500).nullable().catch(null),
  od: z.coerce.number().int().min(0).max(5000).catch(0),
});
const PAGE = 24;
export type CatalogReply = { products: CatalogProduct[]; more: boolean };

/** Našeptávání a listování v katalogu. Odpověď je pro všechny stejná, proto ji smí držet CDN. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const { q, oddeleni, od } = query.parse(Object.fromEntries(params));
  const druh = params.has("druh") ? query.shape.druh.parse(params.get("druh")) : null;
  if (!(await withinRate("katalog", 240))) return NextResponse.json({}, { status: 429 });
  const source = catalog();
  if (!source) return NextResponse.json({}, { status: 503, headers: { "Cache-Control": "no-store" } });
  const found = q.length >= 2 ? source.search(q, PAGE + 1, od) : oddeleni ? source.browse(oddeleni, druh, PAGE + 1, od) : [];
  const reply: CatalogReply = { products: await withSharedPrices(found.slice(0, PAGE)), more: found.length > PAGE };
  return NextResponse.json(reply, { headers: { "Cache-Control": "public, max-age=300, s-maxage=600" } });
}
