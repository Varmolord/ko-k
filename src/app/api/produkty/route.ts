import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { catalog, type CatalogProduct } from "@/lib/catalog";
import { foodGoals } from "@/lib/goals";
import { withinRate } from "@/lib/rate-limit";
import { categorySchema } from "@/lib/schemas";
import { withSharedPrices } from "@/lib/shared-prices";
import { todayInPrague } from "@/lib/dates";
import { shelfIds, shelves } from "@/lib/shelves";

const query = z.object({
  q: z.string().trim().max(80).catch(""),
  oddeleni: categorySchema.nullable().catch(null),
  druh: z.coerce.number().int().min(0).max(500).nullable().catch(null),
  regal: z.enum(shelfIds).nullable().catch(null),
  /** Cíle oddělené čárkou. */
  cil: z.string().max(80).transform((s) => foodGoals.filter((g) => s.split(",").includes(g))).catch([]),
  od: z.coerce.number().int().min(0).max(5000).catch(0),
});
const PAGE = 24;
export type CatalogReply = { products: CatalogProduct[]; more: boolean };

/** Našeptávání a listování v katalogu. Odpověď je pro všechny stejná, proto ji smí držet CDN. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const { q, oddeleni, regal, od, cil } = query.parse(Object.fromEntries(params));
  const druh = params.has("druh") ? query.shape.druh.parse(params.get("druh")) : null;
  if (!(await withinRate("katalog", 240))) return NextResponse.json({}, { status: 429 });
  const source = catalog();
  if (!source) return NextResponse.json({}, { status: 503, headers: { "Cache-Control": "no-store" } });
  const shelf = shelves.find((s) => s.id === regal);
  const found = shelf ? source.shelf(shelf.kinds, todayInPrague(), PAGE, cil) : q.length >= 2 ? source.search(q, PAGE + 1, od, cil) : oddeleni ? source.browse(oddeleni, druh, PAGE + 1, od, cil) : [];
  const reply: CatalogReply = { products: await withSharedPrices(found.slice(0, PAGE)), more: found.length > PAGE };
  return NextResponse.json(reply, { headers: { "Cache-Control": "public, max-age=60, s-maxage=240" } });
}
