import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ANNA = "00000000-0000-4000-8000-000000000001";
const BOB = "00000000-0000-4000-8000-000000000002";
const db = new PGlite();

/** Spustí dotaz stejně jako Supabase Data API: v roli a s identitou uživatele. */
async function as<T>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? ""]);
    await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

beforeAll(async () => {
  // Minimální náhrada prostředí Supabase, včetně starých štědrých výchozích práv.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `);
  for (const file of readdirSync("supabase/migrations").sort()) await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  await db.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2), ($3, '{}')", [
    ANNA, { terms_version: "v1", marketing: "true" }, BOB,
  ]);
  await as(ANNA, "insert into profiles (nickname) values ('Anna')");
  await as(ANNA, "insert into health_profiles (allergies, consent_version, consented_at) values ('{nuts}', 'v1', now())");
  await as(ANNA, "insert into list_items (id, name, category) values (gen_random_uuid(), 'Chléb', 'bakery')");
  await as(ANNA, "insert into wallet_items (id, kind, secret) values (gen_random_uuid(), 'card', 'v1.a.b')");
  await as(ANNA, "insert into list_sync default values");
  await as(ANNA, "insert into coupon_votes (coupon_id, worked) values ('feed:1', true)");
});

const tables = ["profiles", "health_profiles", "consents", "list_items", "wallet_items", "coupon_votes", "list_sync"];

describe("RLS", () => {
  it("je zapnuté na každé tabulce", async () => {
    const { rows } = await db.query<{ relname: string }>(
      "select relname from pg_class c join pg_namespace n on n.oid = relnamespace where nspname = 'public' and relkind = 'r' and not relrowsecurity",
    );
    expect(rows).toEqual([]);
  });

  it.each(tables)("%s: vlastník svá data vidí, cizí účet ne, nepřihlášený nemá přístup", async (table) => {
    expect((await as(ANNA, `select * from ${table}`)).length).toBeGreaterThan(0);
    expect(await as(BOB, `select * from ${table}`)).toEqual([]);
    await expect(as(null, `select * from ${table}`)).rejects.toThrow(/permission denied/);
  });

  it("cizí data nejde změnit, smazat ani vložit cizím jménem", async () => {
    await as(BOB, "update profiles set nickname = 'x'");
    await as(BOB, "delete from list_items");
    expect(await as(ANNA, "select nickname from profiles")).toEqual([{ nickname: "Anna" }]);
    expect(await as(ANNA, "select name from list_items")).toEqual([{ name: "Chléb" }]);
    await expect(as(BOB, "insert into profiles (user_id) values ($1)", [ANNA])).rejects.toThrow(/row-level security/);
    await expect(as(ANNA, "update list_items set user_id = $1", [BOB])).rejects.toThrow(/row-level security/);
  });
});

describe("peněženka a hlasy", () => {
  it("nezašifrovaný text databáze odmítne", async () => {
    await expect(as(ANNA, "insert into wallet_items (id, kind, secret) values (gen_random_uuid(), 'card', '123')")).rejects.toThrow(/check constraint/);
  });
  it("cizí položku nejde převzít ani přepsat", async () => {
    expect(await as(BOB, "update wallet_items set secret = 'v1.x.y' returning id")).toEqual([]);
    await expect(as(BOB, "insert into wallet_items (id, user_id, kind, secret) values (gen_random_uuid(), $1, 'card', 'v1.a.b')", [ANNA])).rejects.toThrow(/row-level security/);
  });
  it("součty hlasů vidí každý, ale jen jako čísla", async () => {
    await as(BOB, "insert into coupon_votes (coupon_id, worked) values ('feed:1', false)");
    const [row] = await as<{ r: unknown }>(null, "select coupon_vote_counts('{feed:1,feed:2}') as r");
    expect(row!.r).toEqual({ "feed:1": { worked: 1, failed: 1 } });
    await expect(as(BOB, "insert into coupon_votes (coupon_id, worked) values ('feed:1', true)")).rejects.toThrow(/duplicate key/);
    await as(BOB, "delete from coupon_votes");
  });
});

describe("sdílení seznamu", () => {
  const token = "A".repeat(43);
  const sync = async (key: string, save: unknown[] = [], remove: string[] = []) =>
    (await as<{ r: { items: { id: string; name: string }[] } | null }>(null, "select shared_list_sync($1, $2::text::jsonb, $3) as r", [key, JSON.stringify(save), remove]))[0]!.r;
  const row = { id: "44444444-4444-4444-8444-444444444444", name: "Mléko", category: "dairy", quantity: 1, store: null, done: false, uses: [] };

  it("bez platného odkazu nevydá nic", async () => {
    expect(await sync(token)).toBeNull();
    expect(await sync("")).toBeNull();
    await expect(as(ANNA, "update list_sync set share_token = 'kratky'")).rejects.toThrow(/check constraint/);
  });
  it("s odkazem jde seznam číst i měnit bez účtu, ale nic dalšího z něj nepozná", async () => {
    await as(ANNA, "update list_sync set share_token = $1", [token]);
    const list = await sync(token, [row]);
    expect(list!.items.map((i) => i.name)).toEqual(["Chléb", "Mléko"]);
    expect(JSON.stringify(list)).not.toContain(ANNA);
    expect((await sync(token, [], [row.id]))!.items).toHaveLength(1);
  });
  it("přes odkaz projde úprava názvu, oddělení i obchodu a jde zase zrušit", async () => {
    const full = async (over: object) => ((await sync(token, [{ ...row, ...over }]))!.items as object[]).find((i) => "id" in i && i.id === row.id);
    expect(await full({ name: "Máslo", category: "pantry", store: "Albert" })).toMatchObject({ name: "Máslo", category: "pantry", store: "Albert" });
    expect(await full({})).toMatchObject({ category: "dairy", store: null });
    await sync(token, [], [row.id]);
  });
  it("cizí položku přes odkaz nepřepíše ani nesmaže", async () => {
    await as(BOB, "insert into list_items (id, name, category) values ($1, 'Bobovo', 'other')", [row.id]);
    await sync(token, [{ ...row, name: "Přepsáno" }]);
    await sync(token, [], [row.id]);
    expect(await as(BOB, "select name from list_items")).toEqual([{ name: "Bobovo" }]);
    await as(BOB, "delete from list_items");
  });
  it("neplatná data odmítne a po zrušení odkaz hned přestane platit", async () => {
    await expect(sync(token, [{ ...row, quantity: 0 }])).rejects.toThrow(/check constraint/);
    await as(ANNA, "update list_sync set share_token = null");
    expect(await sync(token)).toBeNull();
  });
});

describe("souhlasy", () => {
  it("registrace e-mailem zapíše podmínky a marketing zvlášť, bez nich nic", async () => {
    expect(await as(ANNA, "select kind, granted, version from consents order by id")).toEqual([
      { kind: "terms", granted: true, version: "v1" },
      { kind: "marketing", granted: true, version: "v1" },
    ]);
    expect(await as(BOB, "select * from consents")).toEqual([]);
  });
  it("historii nejde přepsat, smazat ani antedatovat", async () => {
    await expect(as(ANNA, "update consents set granted = false")).rejects.toThrow(/permission denied/);
    await expect(as(ANNA, "delete from consents")).rejects.toThrow(/permission denied/);
    await expect(
      as(ANNA, "insert into consents (kind, granted, version, created_at) values ('terms', true, 'v1', '2020-01-01')"),
    ).rejects.toThrow(/permission denied/);
  });
  it("alergie bez souhlasu databáze odmítne", async () => {
    await expect(as(BOB, "insert into health_profiles (allergies) values ('{milk}')")).rejects.toThrow(/null value/);
  });
});

describe("omezení a smazání účtu", () => {
  it("odmítne neplatné hodnoty", async () => {
    await expect(as(ANNA, "update list_items set uses = '{}'")).rejects.toThrow(/check constraint/);
    await expect(as(BOB, "insert into profiles (household_size) values (0)")).rejects.toThrow(/check constraint/);
    await expect(as(BOB, "insert into profiles (goals) values ('{hack}')")).rejects.toThrow(/check constraint/);
  });
  it("smaže jen vlastní účet a všechna jeho data", async () => {
    await expect(as(null, "select delete_own_account()")).rejects.toThrow(/permission denied/);
    await as(ANNA, "select delete_own_account()");
    expect((await db.query("select id from auth.users")).rows).toEqual([{ id: BOB }]);
    for (const table of tables) expect((await db.query(`select * from ${table}`)).rows).toEqual([]);
  });
});

describe("limity AI", () => {
  const take = async (user: string | null, key?: string) =>
    (await as<{ ok: boolean }>(user, "select consume_ai_quota($1) as ok", [key ?? null]))[0]?.ok;
  it("host má 3 dotazy denně, přihlášený 20", async () => {
    const guest = [];
    for (let i = 0; i < 4; i++) guest.push(await take(null, "a"));
    expect(guest).toEqual([true, true, true, false]);
    expect(await take(null, "b")).toBe(true);
    const user = [];
    for (let i = 0; i < 21; i++) user.push(await take(BOB));
    expect(user.filter(Boolean)).toHaveLength(20);
    expect(user.at(-1)).toBe(false);
  });
  it("společný strop hostů neomezí přihlášené", async () => {
    let allowed = 0;
    for (let i = 0; i < 70; i++) if (await take(null, `x${i}`)) allowed++;
    expect(allowed).toBeLessThan(60);
    await db.query("delete from ai_usage where subject = $1", [BOB]);
    expect(await take(BOB)).toBe(true);
  });
  it("počítadlo nejde číst ani přepsat", async () => {
    for (const user of [null, BOB]) {
      await expect(as(user, "select * from ai_usage")).rejects.toThrow(/permission denied/);
      await expect(as(user, "delete from ai_usage")).rejects.toThrow(/permission denied/);
    }
  });
});
