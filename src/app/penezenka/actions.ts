"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { askForCoupons, type AiProblem } from "@/lib/ai";
import { cleanDraft, fromLink, parseSimple, type CouponDraft } from "@/lib/coupon-draft";
import { todayInPrague } from "@/lib/dates";
import { codeTypeSchema } from "@/lib/schemas";
import { getSession } from "@/lib/supabase/server";

const input = z.union([
  z.object({ text: z.string().trim().min(2).max(4000) }),
  z.object({
    /** JPEG zmenšený v prohlížeči. Nikam se neukládá, jen projde do AI. */
    image: z.base64().min(100).max(2_800_000).startsWith("/9j/"),
    barcode: z.object({ value: z.string().min(1).max(500), type: codeTypeSchema }).nullable(),
  }),
]);

export type ReadResult = { ok: true; drafts: CouponDraft[] } | { ok: false; reason: AiProblem | "nothing"; draft?: CouponDraft };

/** Z fotky nebo textu připraví slevy ke kontrole. Nic neukládá. */
export async function readCoupon(raw: unknown): Promise<ReadResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "nothing" };
  const data = parsed.data;
  if ("text" in data) {
    const simple = parseSimple(data.text);
    if (simple) return { ok: true, drafts: [simple] };
  }
  const today = todayInPrague();
  const answer = await askForCoupons("text" in data ? { text: data.text } : { image: data.image }, today, (await getLocale()) === "en" ? "en" : "cs");
  if (!answer.ok) return answer;
  const single = answer.output.length === 1;
  const drafts = answer.output.map((c) => {
    if (!("text" in data)) return cleanDraft(c, today, { barcode: single ? data.barcode : null });
    const draft = cleanDraft(c, today, { text: data.text });
    return single ? { ...draft, url: fromLink(data.text).url } : draft;
  });
  return drafts.length ? { ok: true, drafts } : { ok: false, reason: "nothing" };
}

export async function voteCoupon(id: unknown, vote: unknown): Promise<{ ok: boolean }> {
  const parsed = z.tuple([z.string().regex(/^[\w-]+:.+$/).max(120), z.enum(["worked", "failed"]).nullable()]).safeParse([id, vote]);
  const session = await getSession();
  if (!parsed.success || !session) return { ok: false };
  const [couponId, value] = parsed.data;
  const table = session.supabase.from("coupon_votes");
  const { error } = value
    ? await table.upsert({ user_id: session.userId, coupon_id: couponId, worked: value === "worked" }, { onConflict: "user_id,coupon_id" })
    : await table.delete().eq("user_id", session.userId).eq("coupon_id", couponId);
  if (error) console.error("Hlas se neuložil:", error.code);
  return { ok: !error };
}
