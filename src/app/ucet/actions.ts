"use server";

import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { LOCALE_COOKIE } from "@/i18n/config";
import { healthRow, loadAccount, loadWallet, oldProfileRow, profileRow, walletCrypto } from "@/lib/account";
import { withinRate } from "@/lib/rate-limit";
import { cardProblem, isPaymentCard } from "@/lib/cards";
import { HEALTH_CONSENT_VERSION, TERMS_VERSION } from "@/lib/consents";
import { SIGNUP_COOKIE } from "@/lib/signup-cookie";
import { announce, check, loadSharing, rotateChannel, upsertItems } from "@/lib/list-server";
import {
  allergenSchema, dietSchema, profileSchema, userDataSchema, walletItemSchema, type Health, type UserData, type WalletItem,
  userListSchema,
} from "@/lib/schemas";
import { cookieOptions, providerSchema } from "@/lib/supabase/config";
import { createClient, getSession } from "@/lib/supabase/server";

/** Klíče chyb odpovídají překladům "account.errors". */
export type AuthError =
  | "unavailable" | "email" | "password" | "terms" | "mismatch" | "invalid_credentials" | "email_not_confirmed"
  | "weak_password" | "same_password" | "rate_limit" | "not_sent" | "session" | "generic";
export type FormState = { error?: AuthError; done?: boolean; email?: string };
export type Result = { ok: boolean };

const emailSchema = z.email().max(254);
const passwordSchema = z.string().min(10).max(72);

function authError(code: string | undefined): AuthError {
  switch (code) {
    case "invalid_credentials": case "email_not_confirmed": case "weak_password": case "same_password":
      return code;
    case "over_email_send_rate_limit": case "over_request_rate_limit":
      return "rate_limit";
    case "email_address_not_authorized":
      return "not_sent";
    case "email_address_invalid": case "validation_failed":
      return "email";
    case "session_not_found": case "session_expired": case "reauthentication_needed":
      return "session";
    default:
      console.error("Nečekaná chyba přihlášení:", code);
      return "generic";
  }
}

async function callbackUrl(next: string) {
  const list = await headers();
  const origin = list.get("origin") ?? `https://${list.get("host")}`;
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

/** Brzda hádání hesel a rozesílání e-mailů. Supabase vidí jen adresu serveru, jednotlivce nerozliší. */
const busy = async () => !(await withinRate("auth", 12));

/** Odkaz z e-mailu má přihlásit jen prohlížeč, ze kterého o něj někdo požádal. */
async function rememberRequest() {
  (await cookies()).set(SIGNUP_COOKIE, "1", { ...cookieOptions, path: "/auth", maxAge: 60 * 60 * 24 });
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  if (!supabase) return { error: "unavailable" };
  const email = emailSchema.safeParse(form.get("email"));
  const typed = String(form.get("email") ?? "");
  if (!email.success) return { error: "email", email: typed };
  const password = passwordSchema.safeParse(form.get("password"));
  if (!password.success) return { error: "password", email: typed };
  if (form.get("terms") !== "on") return { error: "terms", email: typed };
  if (await busy()) return { error: "rate_limit", email: typed };

  const { error } = await supabase.auth.signUp({
    email: email.data,
    password: password.data,
    options: {
      emailRedirectTo: await callbackUrl("/pruvodce"),
      data: { terms_version: TERMS_VERSION, marketing: String(form.get("marketing") === "on") },
    },
  });
  // Existující e-mail neprozrazujeme, odpověď vypadá stejně jako u nového.
  if (error && error.code !== "user_already_exists") return { error: authError(error.code), email: typed };
  await rememberRequest();
  return { done: true, email: email.data };
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  if (!supabase) return { error: "unavailable" };
  const email = String(form.get("email") ?? "").slice(0, 254);
  if (await busy()) return { error: "rate_limit", email };
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: String(form.get("password") ?? "").slice(0, 200) });
  if (error) return { error: authError(error.code), email };
  const { data: profile } = await supabase
    .from("profiles").select("language, onboarded_at").eq("user_id", data.user.id).maybeSingle();
  if (profile?.language) {
    (await cookies()).set(LOCALE_COOKIE, profile.language, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  }
  redirect(profile?.onboarded_at ? "/" : "/pruvodce");
}

export async function signInWith(provider: string) {
  const supabase = await createClient();
  if (!supabase) redirect("/ucet/prihlaseni");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: providerSchema.parse(provider),
    options: { redirectTo: await callbackUrl("/pruvodce") },
  });
  redirect(error ? "/ucet/prihlaseni?stav=chyba" : data.url);
}

export async function resendConfirmation(email: string): Promise<FormState> {
  const supabase = await createClient();
  if (!supabase) return { error: "unavailable" };
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { error: "email" };
  if (await busy()) return { error: "rate_limit" };
  const { error } = await supabase.auth.resend({
    type: "signup", email: parsed.data, options: { emailRedirectTo: await callbackUrl("/pruvodce") },
  });
  if (error) return { error: authError(error.code) };
  await rememberRequest();
  return { done: true };
}

export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  if (!supabase) return { error: "unavailable" };
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { error: "email", email: String(form.get("email") ?? "") };
  if (await busy()) return { error: "rate_limit", email: email.data };
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: await callbackUrl("/ucet/nove-heslo"),
  });
  if (error) return { error: authError(error.code), email: email.data };
  await rememberRequest();
  return { done: true, email: email.data };
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return { error: "session" };
  const password = passwordSchema.safeParse(form.get("password"));
  if (!password.success) return { error: "password" };
  if (form.get("password") !== form.get("again")) return { error: "mismatch" };
  const { error } = await session.supabase.auth.updateUser({ password: password.data });
  if (error) return { error: authError(error.code) };
  // Kdo se do účtu dostal se starým heslem, tímhle o přístup přijde.
  const { error: others } = await session.supabase.auth.signOut({ scope: "others" });
  if (others) console.error("Ostatní zařízení se neodhlásila:", others.code);
  return { done: true };
}

/** Přesměruje až klient, nejdřív totiž maže data ze zařízení. */
export async function signOut() {
  const supabase = await createClient();
  await supabase?.auth.signOut({ scope: "local" });
}

/** Spustí zápis jménem přihlášeného a chybu zaloguje bez osobních údajů. */
async function write(run: (session: NonNullable<Awaited<ReturnType<typeof getSession>>>) => Promise<unknown>): Promise<Result> {
  const session = await getSession();
  if (!session) return { ok: false };
  try {
    await run(session);
    return { ok: true };
  } catch (error) {
    console.error("Zápis selhal:", !(error instanceof Error) ? "neznámá chyba" : error.name === "ZodError" ? "neplatný vstup" : error.message);
    return { ok: false };
  }
}
export async function acceptTerms(marketing: boolean): Promise<Result> {
  return write(async ({ supabase }) => {
    const rows = [{ kind: "terms", granted: true, version: TERMS_VERSION }];
    if (marketing === true) rows.push({ kind: "marketing", granted: true, version: TERMS_VERSION });
    check(await supabase.from("consents").insert(rows));
  });
}

export async function setMarketing(granted: boolean): Promise<Result> {
  return write(async ({ supabase }) => {
    check(await supabase.from("consents").insert({ kind: "marketing", granted: z.boolean().parse(granted), version: TERMS_VERSION }));
  });
}

/** Souhlas se sdílením cen z účtenek. Odvoláním zmizí i ceny, které už sdílené byly. */
export async function setSharesPrices(granted: unknown): Promise<Result> {
  return write(async ({ supabase, userId }) => {
    const on = z.boolean().parse(granted);
    check(await supabase.from("consents").insert({ kind: "prices", granted: on, version: TERMS_VERSION }));
    if (!on) check(await supabase.from("shared_prices").delete().eq("user_id", userId));
  });
}

export async function saveProfile(input: unknown): Promise<Result> {
  return write(async ({ supabase, userId }) => {
    const profile = profileSchema.parse(input);
    const { error } = await supabase.from("profiles").upsert({ user_id: userId, ...profileRow(profile) });
    if (!error) return;
    // Bez migrace uložíme aspoň zbytek. Když se tím něco ztratí, musí se to člověk dozvědět.
    const old = oldProfileRow(profile);
    check(await supabase.from("profiles").upsert({ user_id: userId, ...old }));
    if (profile.brands.length || old.goals.length < profile.goals.length) check({ error });
  });
}

const healthInput = z.object({ allergies: z.array(allergenSchema), diets: z.array(dietSchema), consent: z.literal(true) });

/** Uloží alergie a diety. Bez výslovného souhlasu neprojde validací. */
export async function saveHealth(input: unknown): Promise<Result> {
  return write(async ({ supabase, userId }) => {
    const { allergies, diets } = healthInput.parse(input);
    check(await supabase.from("consents").insert({ kind: "health", granted: true, version: HEALTH_CONSENT_VERSION }));
    const health: Health = { allergies, diets, consentVersion: HEALTH_CONSENT_VERSION, consentedAt: new Date().toISOString() };
    check(await supabase.from("health_profiles").upsert({ user_id: userId, ...healthRow(health) }));
  });
}

/** Odvolání souhlasu: nejdřív smaže údaje, pak odvolání zapíše. */
export async function removeHealth(): Promise<Result> {
  return write(async ({ supabase, userId }) => {
    check(await supabase.from("health_profiles").delete().eq("user_id", userId));
    check(await supabase.from("consents").insert({ kind: "health", granted: false, version: HEALTH_CONSENT_VERSION }));
  });
}

/** null = hlavní seznam. */
const listRef = z.uuid().nullable();
const newToken = () => randomBytes(32).toString("base64url");

/** Odkaz ke sdílení jednoho seznamu, null = nesdílí se. `available` je false, když chybí migrace. */
export async function getSharing(listId: unknown): Promise<{ available: boolean; token: string | null }> {
  const session = await getSession();
  const list = listRef.safeParse(listId);
  const sharing = session && list.success && (await loadSharing(session.supabase, session.userId));
  if (!sharing) return { available: false, token: null };
  if (!list.data) return { available: true, token: sharing.token };
  const { data } = await session.supabase.from("lists").select("share_token").eq("user_id", session.userId).eq("id", list.data).maybeSingle();
  return { available: data !== null, token: data?.share_token ?? null };
}

/** Zapne nebo zruší sdílení. Zrušený odkaz i kanál přestanou platit hned. */
export async function setSharing(on: unknown, listId: unknown): Promise<{ ok: boolean; token: string | null }> {
  let token: string | null = null;
  const result = await write(async ({ supabase, userId }) => {
    token = z.boolean().parse(on) ? newToken() : null;
    const list = listRef.parse(listId);
    if (list) check(await supabase.from("lists").update({ share_token: token }).eq("user_id", userId).eq("id", list));
    // Komu odkaz přestal platit, ten to uvidí hned.
    await rotateChannel(supabase, userId, list ? undefined : token);
  });
  return { ...result, token: result.ok ? token : null };
}

export type Person = { id: string; label: string; accepted: boolean };

/** Koho jsem na seznam přizval. null = databázi chybí migrace. */
export async function getPeople(listId: unknown): Promise<Person[] | null> {
  const session = await getSession();
  const list = listRef.safeParse(listId);
  if (!session || !list.success) return null;
  const query = session.supabase.from("list_members").select("id, label, accepted").eq("owner_id", session.userId);
  const { data, error } = await (list.data ? query.eq("list_id", list.data) : query.is("list_id", null)).order("created_at");
  return error ? null : data;
}

/** Hledá podle začátku jména, jen mezi lidmi, kteří si to v profilu zapnuli. */
export async function findPeople(query: unknown): Promise<{ id: string; name: string }[]> {
  const session = await getSession();
  const text = z.string().trim().min(3).max(60).safeParse(query);
  if (!session || !text.success || !(await withinRate("people", 40))) return [];
  const { data } = await session.supabase.rpc("find_people", { query: text.data });
  return z.array(z.object({ id: z.uuid(), name: z.string() })).safeParse(data).data ?? [];
}

const inviteInput = z.object({ listId: listRef, to: z.union([z.object({ email: emailSchema }), z.object({ person: z.uuid() })]) });

/** Pozve člověka na seznam. Jestli účet s tím e-mailem existuje, se nedozví ani server aplikace. */
export async function inviteToList(input: unknown): Promise<Result> {
  if (!(await withinRate("invite", 15))) return { ok: false };
  return write(async ({ supabase, userId }) => {
    const { listId, to } = inviteInput.parse(input);
    // Založí kanál pro živé změny, pokud ještě není.
    await loadSharing(supabase, userId);
    check(await supabase.rpc("invite_to_list", { list: listId, to_email: "email" in to ? to.email : null, person: "person" in to ? to.person : null }));
  });
}

export async function removePerson(id: unknown): Promise<Result> {
  return write(async ({ supabase, userId }) => {
    check(await supabase.from("list_members").delete().eq("owner_id", userId).eq("id", z.uuid().parse(id)));
    await rotateChannel(supabase, userId);
  });
}

const membershipSchema = z.object({ id: z.uuid(), name: z.string().nullable(), owner: z.string(), accepted: z.boolean() });
export type Membership = z.infer<typeof membershipSchema>;

/** Seznamy, které se mnou někdo sdílí, i s čekajícími pozvánkami. */
export async function getMemberships(): Promise<Membership[]> {
  const session = await getSession();
  if (!session) return [];
  const { data } = await session.supabase.rpc("lists_shared_with_me");
  return z.array(membershipSchema).safeParse(data).data ?? [];
}

/** Přijme pozvánku, odmítne ji, nebo ze seznamu odejde. */
export async function answerInvite(id: unknown, accept: unknown): Promise<Result> {
  return write(async ({ supabase }) => {
    check(await supabase.rpc("answer_invite", { invite: z.uuid().parse(id), accept: z.boolean().parse(accept) }));
  });
}

/** Jde mě najít podle jména? null = databázi chybí migrace. */
export async function getFindable(): Promise<boolean | null> {
  const session = await getSession();
  if (!session) return null;
  const { data, error } = await session.supabase.from("profiles").select("findable").eq("user_id", session.userId).maybeSingle();
  return error ? null : data?.findable ?? false;
}

export async function setFindable(on: unknown): Promise<Result> {
  return write(async ({ supabase, userId }) => check(await supabase.from("profiles").update({ findable: z.boolean().parse(on) }).eq("user_id", userId)));
}

/** Založí nebo přejmenuje další seznam. */
export async function saveList(input: unknown): Promise<Result> {
  return write(async ({ supabase, userId }) => {
    const { id, name } = userListSchema.parse(input);
    check(await supabase.from("lists").upsert({ id, user_id: userId, name }, { onConflict: "id" }));
    await announce((await loadSharing(supabase, userId))?.channel ?? null);
  });
}

/** Smaže další seznam i s položkami. Hlavní seznam smazat nejde. */
export async function deleteList(id: unknown): Promise<Result> {
  return write(async ({ supabase, userId }) => {
    check(await supabase.from("lists").delete().eq("user_id", userId).eq("id", z.uuid().parse(id)));
    await announce((await loadSharing(supabase, userId))?.channel ?? null);
  });
}

const walletInput = walletItemSchema.refine((i) => i.kind === "card" ? !cardProblem(i) : !i.code || !isPaymentCard(i.code));

function sealedRow(userId: string, item: WalletItem) {
  if (!walletCrypto) throw new Error("chybí WALLET_SECRET");
  return { id: item.id, user_id: userId, kind: item.kind, secret: walletCrypto.seal(userId, item) };
}

export async function saveWalletItem(input: unknown): Promise<Result> {
  return write(async ({ supabase, userId }) => {
    check(await supabase.from("wallet_items").upsert(sealedRow(userId, walletInput.parse(input))));
  });
}

export async function deleteWalletItem(id: unknown): Promise<Result> {
  return write(async ({ supabase, userId }) => {
    check(await supabase.from("wallet_items").delete().eq("user_id", userId).eq("id", z.uuid().parse(id)));
  });
}

/**
 * Převede data hosta do účtu. Opakované spuštění nic nezdvojí. Profil, který už
 * v účtu je, se nepřepíše, alergie se sčítají, aby se žádná neztratila.
 */
export async function importGuest(input: unknown, walletItems: unknown): Promise<{ ok: true; data: UserData; wallet: WalletItem[] | null; listsAvailable: boolean } | { ok: false }> {
  const session = await getSession();
  if (!session) return { ok: false };
  const { supabase, userId } = session;
  const result = await write(async () => {
    const guest = userDataSchema.parse(input);
    const current = await loadAccount(session);
    if (current.status !== "ok" || current.needsTerms) throw new Error("účet není připravený na převod");
    // Bez tabulky s dalšími seznamy přejdou všechny věci na hlavní.
    const lists = current.listsAvailable ? guest.lists : [];
    if (lists.length) check(await supabase.from("lists").upsert(lists.map((l) => ({ ...l, user_id: userId })), { onConflict: "id", ignoreDuplicates: true }));
    if (guest.items.length) {
      const known = new Set(lists.map((l) => l.id));
      await upsertItems(supabase, userId, guest.items.map((i) => ({ ...i, listId: i.listId && known.has(i.listId) ? i.listId : null })), true);
    }
    // Bez zapnuté peněženky v účtu zůstanou karty v prohlížeči.
    const wallet = z.array(walletInput).max(300).parse(walletItems);
    if (wallet.length && current.wallet) {
      const move = (items: WalletItem[]) => supabase.from("wallet_items").upsert(items.map((i) => sealedRow(userId, i)), { onConflict: "id", ignoreDuplicates: true });
      const moved = await move(wallet);
      // Bez migrace card_images se větší obrázky nevejdou. Karty převedeme aspoň bez nich.
      check(moved.error?.code === "23514" ? await move(wallet.map((i) => (i.kind === "card" ? { ...i, image: null } : i))) : moved);
    }
    if (guest.health) {
      const saved = await saveHealth({
        allergies: [...new Set([...guest.health.allergies, ...(current.data.health?.allergies ?? [])])],
        diets: [...new Set([...guest.health.diets, ...(current.data.health?.diets ?? [])])],
        consent: true,
      });
      if (!saved.ok) throw new Error("alergie se nepřevedly");
    }
    // Profil až nakonec: dokud chybí, převod se po chybě zopakuje sám.
    if (!current.hasProfile) {
      const { error } = await supabase.from("profiles").upsert({ user_id: userId, ...profileRow(guest.profile) });
      if (error) check(await supabase.from("profiles").upsert({ user_id: userId, ...oldProfileRow(guest.profile) }));
    }
  });
  if (!result.ok) return { ok: false };
  const account = await loadAccount(session);
  return account.status === "ok" ? { ok: true, data: account.data, wallet: account.wallet, listsAvailable: account.listsAvailable } : { ok: false };
}

export async function exportAccount(): Promise<{ ok: true; json: string } | { ok: false }> {
  const session = await getSession();
  if (!session) return { ok: false };
  const { supabase, userId, email } = session;
  const all = (table: string) => supabase.from(table).select("*").eq("user_id", userId);
  const [[profile, health, consents, items], votes, wallet, lists, purchases, recipes, shared, pantry] = await Promise.all([
    Promise.all(["profiles", "health_profiles", "consents", "list_items"].map(all)),
    all("coupon_votes"), loadWallet(session), all("lists"), all("purchases"), all("recipes"), all("shared_prices"), all("pantry"),
  ]);
  if (!profile || !health || !consents || !items || [profile, health, consents, items].some((r) => r.error)) return { ok: false };
  return {
    ok: true,
    json: JSON.stringify(
      {
        exportedAt: new Date().toISOString(), email, userId,
        profile: profile.data, allergiesAndDiets: health.data, consents: consents.data, shoppingList: items.data, otherLists: lists.data, purchases: purchases.data, recipes: recipes.data, sharedPrices: shared.data, pantry: pantry.data,
        wallet, couponVotes: votes.data,
      },
      null, 2,
    ),
  };
}

export async function deleteAccount(): Promise<Result> {
  const result = await write(async ({ supabase }) => check(await supabase.rpc("delete_own_account")));
  if (result.ok) {
    const store = await cookies();
    for (const { name } of store.getAll()) if (name.startsWith("sb-")) store.delete(name);
  }
  return result;
}
