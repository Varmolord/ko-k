import "server-only";
import type { getSession } from "./supabase/server";
import { emptyProfile, healthSchema, listItemSchema, profileSchema, type Health, type ListItem, type Profile, type UserData } from "./schemas";

export type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export type Account =
  | { status: "unavailable"; email: string | null }
  | { status: "ok"; userId: string; email: string | null; needsTerms: boolean; hasProfile: boolean; marketing: boolean; data: UserData };

const profileColumns =
  "nickname, language, city, goals, tastes, likes, dislikes, monthlyBudget:monthly_budget, householdSize:household_size, stores, loyaltyCards:loyalty_cards, dealAlerts:deal_alerts, onboardedAt:onboarded_at";
const healthColumns = "allergies, diets, consentVersion:consent_version, consentedAt:consented_at";

export const profileRow = (p: Profile) => ({
  nickname: p.nickname, language: p.language, city: p.city, goals: p.goals, tastes: p.tastes,
  likes: p.likes, dislikes: p.dislikes, monthly_budget: p.monthlyBudget, household_size: p.householdSize,
  stores: p.stores, loyalty_cards: p.loyaltyCards, deal_alerts: p.dealAlerts, onboarded_at: p.onboardedAt,
});
export const healthRow = (h: Health) => ({
  allergies: h.allergies, diets: h.diets, consent_version: h.consentVersion, consented_at: h.consentedAt,
});
export const itemRow = (i: ListItem) => ({
  id: i.id, name: i.name, category: i.category, quantity: i.quantity, store: i.store, done: i.done, uses: i.uses,
});

/**
 * Načte data účtu. Při chybě vrací "unavailable", nikdy prázdný profil:
 * ten by vypadal, jako by uživatel neměl žádné alergie.
 */
export async function loadAccount({ supabase, userId, email }: Session): Promise<Account> {
  const [profile, health, consents, items] = await Promise.all([
    supabase.from("profiles").select(profileColumns).eq("user_id", userId).maybeSingle(),
    supabase.from("health_profiles").select(healthColumns).eq("user_id", userId).maybeSingle(),
    supabase.from("consents").select("kind, granted").eq("user_id", userId).order("id", { ascending: true }),
    // Hvězdička schválně: nová verze aplikace tak načte seznam i před spuštěním migrace.
    supabase.from("list_items").select("*").eq("user_id", userId).order("created_at"),
  ]);
  const error = profile.error ?? health.error ?? consents.error ?? items.error;
  if (error) {
    console.error("Načtení účtu selhalo:", error.code, error.message);
    return { status: "unavailable", email };
  }
  try {
    const consent = (kind: string) => (consents.data ?? []).findLast((c) => c.kind === kind)?.granted === true;
    return {
      status: "ok", userId, email,
      needsTerms: !consent("terms"),
      hasProfile: profile.data !== null,
      marketing: consent("marketing"),
      data: {
        profile: profile.data ? profileSchema.parse(profile.data) : emptyProfile,
        health: health.data ? healthSchema.parse(health.data) : null,
        items: listItemSchema.array().parse(items.data),
      },
    };
  } catch {
    console.error("Data účtu neodpovídají schématu");
    return { status: "unavailable", email };
  }
}
