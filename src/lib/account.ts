import "server-only";
import { z } from "zod";
import type { getSession } from "./supabase/server";
import { createWalletCrypto } from "./wallet-crypto";
import { emptyProfile, healthSchema, profileSchema, readItems, userListSchema, type Health, type ListItem, type Profile, type UserData, type UserList, type WalletItem } from "./schemas";

export type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export type Account =
  | { status: "unavailable"; email: string | null }
  | { status: "ok"; userId: string; email: string | null; needsTerms: boolean; hasProfile: boolean; marketing: boolean; /** null = ještě jsme se neptali. */ sharesPrices: boolean | null; data: UserData; /** null = peněženka v účtu není zapnutá nebo ji nejde přečíst. */ wallet: WalletItem[] | null; /** false = v databázi chybí migrace s dalšími seznamy. */ listsAvailable: boolean };

/** Sloupec se značkami chybí, dokud se nespustí migrace. Účet se musí načíst i bez něj. */
const readProfile = (r: Record<string, unknown>): Profile => profileSchema.parse({
  nickname: r.nickname, language: r.language, city: r.city, goals: r.goals, brands: r.brands ?? [], tastes: r.tastes, likes: r.likes, dislikes: r.dislikes, monthlyBudget: r.monthly_budget,
  householdSize: r.household_size, stores: r.stores, loyaltyCards: r.loyalty_cards, dealAlerts: r.deal_alerts, onboardedAt: r.onboarded_at,
});
const healthColumns = "allergies, diets, consentVersion:consent_version, consentedAt:consented_at";

export const profileRow = (p: Profile) => ({
  nickname: p.nickname, language: p.language, city: p.city, goals: p.goals, brands: p.brands, tastes: p.tastes,
  likes: p.likes, dislikes: p.dislikes, monthly_budget: p.monthlyBudget, household_size: p.householdSize,
  stores: p.stores, loyalty_cards: p.loyaltyCards, deal_alerts: p.dealAlerts, onboarded_at: p.onboardedAt,
});
/** Co jde uložit do databáze bez migrace s novými cíli a značkami. */
export const oldProfileRow = (p: Profile) => {
  const row: Partial<ReturnType<typeof profileRow>> = profileRow(p);
  delete row.brands;
  return { ...row, goals: p.goals.filter((g) => ["save", "healthy", "protein", "quick", "discover"].includes(g)) };
};
export const healthRow = (h: Health) => ({
  allergies: h.allergies, diets: h.diets, consent_version: h.consentVersion, consented_at: h.consentedAt,
});
export const itemRow = (i: ListItem) => ({
  id: i.id, name: i.name, category: i.category, quantity: i.quantity, store: i.store, done: i.done, uses: i.uses, list_id: i.listId, price: i.price,
});

export const walletCrypto = createWalletCrypto(process.env.WALLET_SECRET);

/** Bez klíče nebo tabulky zbytek účtu funguje dál, jen peněženka hlásí, že není zapnutá. */
export async function loadWallet({ supabase, userId }: Pick<Session, "supabase" | "userId">): Promise<WalletItem[] | null> {
  if (!walletCrypto) return null;
  const { data, error } = await supabase.from("wallet_items").select("id, secret").eq("user_id", userId).order("created_at");
  if (error) {
    console.error("Peněženku nejde načíst:", error.code);
    return null;
  }
  try {
    return data.map((row) => walletCrypto.open(userId, row.id, row.secret));
  } catch {
    console.error("Peněženku nejde rozšifrovat. Změnil se WALLET_SECRET?");
    return null;
  }
}

/** null = tabulka ještě není, aplikace pak umí jen hlavní seznam. */
export async function loadLists({ supabase, userId }: Pick<Session, "supabase" | "userId">): Promise<UserList[] | null> {
  const { data, error } = await supabase.from("lists").select("id, name").eq("user_id", userId).order("created_at").order("id");
  return error ? null : z.array(userListSchema).parse(data);
}

/**
 * Načte data účtu. Při chybě vrací "unavailable", nikdy prázdný profil:
 * ten by vypadal, jako by uživatel neměl žádné alergie.
 */
export async function loadAccount({ supabase, userId, email }: Session): Promise<Account> {
  const [profile, health, consents, items, wallet, lists] = await Promise.all([
    supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("health_profiles").select(healthColumns).eq("user_id", userId).maybeSingle(),
    supabase.from("consents").select("kind, granted").eq("user_id", userId).order("id", { ascending: true }),
    // Hvězdička schválně: nová verze aplikace tak načte seznam i před spuštěním migrace.
    supabase.from("list_items").select("*").eq("user_id", userId).order("created_at").order("id"),
    loadWallet({ supabase, userId }),
    loadLists({ supabase, userId }),
  ]);
  const error = profile.error ?? health.error ?? consents.error ?? items.error;
  if (error) {
    console.error("Načtení účtu selhalo:", error.code);
    return { status: "unavailable", email };
  }
  try {
    const answer = (kind: string): boolean | null => (consents.data ?? []).findLast((c) => c.kind === kind)?.granted ?? null;
    const consent = (kind: string) => answer(kind) === true;
    return {
      status: "ok", userId, email,
      needsTerms: !consent("terms"),
      hasProfile: profile.data !== null,
      marketing: consent("marketing"), sharesPrices: answer("prices"),
      wallet, listsAvailable: lists !== null,
      data: {
        profile: profile.data ? readProfile(profile.data) : emptyProfile,
        health: health.data ? healthSchema.parse(health.data) : null,
        items: readItems(items.data), lists: lists ?? [],
      },
    };
  } catch {
    console.error("Data účtu neodpovídají schématu");
    return { status: "unavailable", email };
  }
}
