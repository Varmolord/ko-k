import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ANNA = "00000000-0000-4000-8000-000000000001";
const BOB = "00000000-0000-4000-8000-000000000002";
const CHATA = "11111111-1111-4111-8111-111111111111";
const db = new PGlite();
const migrations = readdirSync("supabase/migrations").sort();
const HARDENING = migrations.find((f) => f.endsWith("_hardening.sql"))!;
const sql = (file: string) => readFileSync(`supabase/migrations/${file}`, "utf8");
/** Minimální náhrada prostředí Supabase, včetně starých štědrých výchozích práv. */
const SUPABASE = `
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`;

/** Spustí dotaz stejně jako Supabase Data API: v roli a s identitou uživatele. */
async function as<T>(user: string | null, query: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? ""]);
    await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
    return (await tx.query<T>(query, params)).rows;
  });
}

beforeAll(async () => {
  await db.exec(SUPABASE);
  for (const file of migrations) await db.exec(sql(file));
  await db.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2), ($3, '{}')", [
    ANNA, { terms_version: "v1", marketing: "true" }, BOB,
  ]);
  await as(ANNA, "insert into profiles (nickname) values ('Anna')");
  await as(ANNA, "insert into health_profiles (allergies, consent_version, consented_at) values ('{nuts}', 'v1', now())");
  await as(ANNA, "insert into list_items (id, name, category) values (gen_random_uuid(), 'Chléb', 'bakery')");
  await as(ANNA, "insert into wallet_items (id, kind, secret) values (gen_random_uuid(), 'card', 'v1.a.b')");
  await as(ANNA, "insert into list_sync default values");
  await as(ANNA, "insert into lists (id, name) values ($1, 'Chata')", [CHATA]);
  await as(ANNA, `insert into purchases (id, bought_on, items) values (gen_random_uuid(), '2026-12-29', '[{"name":"Mléko"}]')`);
  await as(ANNA, "insert into coupon_votes (coupon_id, worked) values ('feed:1', true)");
});

const tables = ["profiles", "health_profiles", "consents", "list_items", "wallet_items", "coupon_votes", "list_sync", "lists", "purchases"];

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

  it("tabulky mají jen práva, která aplikace potřebuje, a nikdo nesmí obejít RLS přes TRUNCATE", async () => {
    const { rows } = await db.query<{ t: string; g: string; p: string }>(
      `select table_name as t, grantee as g, string_agg(privilege_type, ',' order by privilege_type) as p
       from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC') group by 1, 2 order by 1`,
    );
    const all = "DELETE,INSERT,SELECT,UPDATE";
    expect(rows).toEqual([
      ...["coupon_votes", "health_profiles", "list_items"].map((t) => ({ t, g: "authenticated", p: all })),
      { t: "list_sync", g: "authenticated", p: "INSERT,SELECT,UPDATE" },
      ...["lists", "profiles", "purchases", "wallet_items"].map((t) => ({ t, g: "authenticated", p: all })),
      { t: "consents", g: "authenticated", p: "SELECT" },
    ].sort((x, y) => x.t.localeCompare(y.t)));
  });
  it("každá funkce má pevný search_path a host smí volat jen to, co má", async () => {
    const { rows } = await db.query<{ name: string; definer: boolean; config: string[] | null; anon: boolean; user: boolean }>(
      `select proname as name, prosecdef as definer, proconfig as config, has_function_privilege('anon', oid, 'execute') as anon,
              has_function_privilege('authenticated', oid, 'execute') as user
       from pg_proc where pronamespace = 'public'::regnamespace order by proname`,
    );
    for (const f of rows) expect(f.config, f.name).toEqual(['search_path=""']);
    const callable = (who: "anon" | "user") => rows.filter((f) => f[who] && f.definer).map((f) => f.name);
    expect(callable("anon")).toEqual(["consume_ai_quota", "coupon_vote_counts", "shared_list_sync"]);
    expect(callable("user")).toEqual(["consume_ai_quota", "coupon_vote_counts", "delete_own_account", "shared_list_sync"]);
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
  it("tvar množství hlídá i při zápisu mimo aplikaci, jinak by majiteli rozbil účet", async () => {
    const use = { dish: "Bábovka", amount: 250, unit: "g" };
    expect((await sync(token, [{ ...row, uses: [use] }]))!.items).toHaveLength(2);
    for (const uses of [[{ dish: 5 }], [{ ...use, amount: "250" }], [{ ...use, amount: 0 }], [{ ...use, unit: "kg" }], [{ ...use, dish: " " }], ["x"], [null], {}, [use, {}]]) {
      await expect(sync(token, [{ ...row, uses }]), JSON.stringify(uses)).rejects.toThrow(/check constraint/);
    }
    await sync(token, [], [row.id]);
  });
  it("přes odkaz nejde seznam přeplnit", async () => {
    const many = (n: number) => Array.from({ length: n }, () => ({ ...row, id: crypto.randomUUID() }));
    await expect(sync(token, many(500))).rejects.toThrow(/list is full/);
    await expect(sync(token, many(501))).rejects.toThrow(/too many items/);
    expect((await sync(token))!.items).toHaveLength(1);
  });
  it("neplatná data odmítne a po zrušení odkaz hned přestane platit", async () => {
    await expect(sync(token, [{ ...row, quantity: 0 }])).rejects.toThrow(/check constraint/);
    await as(ANNA, "update list_sync set share_token = null");
    expect(await sync(token)).toBeNull();
  });
});

describe("víc seznamů a historie", () => {
  const token = "B".repeat(43);
  const sync = async (key: string, save: unknown[] = [], remove: string[] = []) =>
    (await as<{ r: { items: { id: string; name: string; price: number | null }[] } | null }>(null, "select shared_list_sync($1, $2::text::jsonb, $3) as r", [key, JSON.stringify(save), remove]))[0]!.r;
  const row = { id: "55555555-5555-4555-8555-555555555555", name: "Uhlí", category: "other", quantity: 1, store: null, done: false, uses: [], price: 129.9 };

  it("položka nejde zařadit do cizího ani neznámého seznamu", async () => {
    const insert = (user: string, list: string) => as(user, "insert into list_items (id, name, category, list_id) values (gen_random_uuid(), 'x', 'other', $1)", [list]);
    await expect(insert(BOB, CHATA)).rejects.toThrow(/foreign key/);
    await expect(insert(ANNA, crypto.randomUUID())).rejects.toThrow(/foreign key/);
  });
  it("cizí seznam ani nákup nejde přejmenovat, sdílet ani smazat", async () => {
    await as(BOB, "update lists set name = 'x', share_token = $1", [token]);
    await as(BOB, "delete from lists");
    await as(BOB, "delete from purchases");
    expect(await as(ANNA, "select name, share_token from lists")).toEqual([{ name: "Chata", share_token: null }]);
    expect(await as(ANNA, "select 1 as x from purchases")).toHaveLength(1);
    await expect(as(BOB, "insert into lists (id, user_id, name) values (gen_random_uuid(), $1, 'x')", [ANNA])).rejects.toThrow(/row-level security/);
  });
  it("odkaz na jeden seznam nevydá ani nezmění ostatní", async () => {
    await as(ANNA, "update lists set share_token = $1", [token]);
    const [bread] = await as<{ id: string }>(ANNA, "select id from list_items where list_id is null");
    const list = await sync(token, [row, { ...row, id: bread!.id, name: "Přepsáno" }], [bread!.id]);
    expect(list!.items.map((i) => [i.name, Number(i.price)])).toEqual([["Uhlí", 129.9]]);
    expect(await as(ANNA, "select name, list_id from list_items order by name")).toEqual([{ name: "Chléb", list_id: null }, { name: "Uhlí", list_id: CHATA }]);
    // A naopak: odkaz na hlavní seznam nevidí Chatu.
    const main = "C".repeat(43);
    await as(ANNA, "update list_sync set share_token = $1", [main]);
    expect((await sync(main, [], [row.id]))!.items.map((i) => i.name)).toEqual(["Chléb"]);
    expect((await sync(token))!.items).toHaveLength(1);
    await as(ANNA, "update list_sync set share_token = null");
    await expect(sync(token, [{ ...row, price: -1 }])).rejects.toThrow(/check constraint/);
  });
  it("se seznamem zmizí jeho položky a odkaz, hlavní seznam zůstane", async () => {
    await as(ANNA, "delete from lists");
    expect(await sync(token)).toBeNull();
    expect(await as(ANNA, "select name from list_items")).toEqual([{ name: "Chléb" }]);
    await as(ANNA, "insert into lists (id, name) values ($1, 'Chata')", [CHATA]);
  });
  it("hlídá tvar i počet", async () => {
    const buy = (items: string, total = 1) => as(BOB, "insert into purchases (id, bought_on, items, total) values (gen_random_uuid(), '2026-12-29', $1::text::jsonb, $2)", [items, total]);
    await expect(buy("[]")).rejects.toThrow(/check constraint/);
    await expect(buy("{}")).rejects.toThrow(/check constraint|array/);
    await expect(buy('[{"name":"x"}]', -1)).rejects.toThrow(/check constraint/);
    await expect(as(BOB, "insert into lists (id, name) select gen_random_uuid(), 'x' from generate_series(1, 21)")).rejects.toThrow(/too many rows/);
    await expect(as(BOB, "insert into lists (id, name) values (gen_random_uuid(), '  ')")).rejects.toThrow(/check constraint/);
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
  it("počet řádků na účet má strop i při přímém volání databáze", async () => {
    const fill = (n: number) => as(BOB, "insert into list_items (id, name, category) select gen_random_uuid(), 'x', 'other' from generate_series(1, $1::int)", [n]);
    await fill(1000);
    await expect(fill(1)).rejects.toThrow(/too many rows/);
    await as(BOB, "update list_items set done = true");
    await as(BOB, "delete from list_items");
    await expect(as(BOB, "insert into wallet_items (id, kind, secret) select gen_random_uuid(), 'card', 'v1.a.b' from generate_series(1, 601)")).rejects.toThrow(/too many rows/);
    await expect(as(BOB, "insert into consents (kind, granted, version) select 'marketing', true, 'v1' from generate_series(1, 1001)")).rejects.toThrow(/too many rows/);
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
  it("náhodné klíče po vyčerpání nezakládají řádky a odmítnutý host neubírá ostatním", async () => {
    await db.exec("delete from ai_usage");
    for (let i = 0; i < 20; i++) await take(null, "stejný");
    expect((await db.query("select used from ai_usage where subject = 'all:guests'")).rows).toEqual([{ used: 3 }]);
    for (let i = 0; i < 100; i++) await take(null, `n${i}`);
    expect((await db.query("select used from ai_usage where subject = 'all:guests'")).rows).toEqual([{ used: 60 }]);
    expect((await db.query<{ n: number }>("select count(*)::int as n from ai_usage")).rows[0]!.n).toBe(59);
  });
  it("souběžné dotazy limit nepřekročí", async () => {
    await db.exec("delete from ai_usage");
    expect((await Promise.all(Array.from({ length: 30 }, () => take(BOB)))).filter(Boolean)).toHaveLength(20);
  });
  it("počítadlo nejde číst ani přepsat", async () => {
    for (const user of [null, BOB]) {
      await expect(as(user, "select * from ai_usage")).rejects.toThrow(/permission denied/);
      await expect(as(user, "delete from ai_usage")).rejects.toThrow(/permission denied/);
    }
  });
});

describe("zpevňující migrace", () => {
  const optional = migrations.filter((f) => /uses|wallet|sharing/.test(f));
  const TRIGGERS = "select tgname from pg_trigger where tgname = 'row_limit'";
  it("projde i bez nepovinných migrací, po nich znovu a opakovaně", async () => {
    const fresh = new PGlite();
    await fresh.exec(SUPABASE);
    for (const file of migrations.filter((f) => !optional.includes(f) && f <= HARDENING)) await fresh.exec(sql(file));
    for (const file of [...optional, HARDENING, HARDENING]) await fresh.exec(sql(file));
    expect((await fresh.query(TRIGGERS)).rows).toHaveLength(4);
    await fresh.close();
  });
  it("soubor vse-najednou odpovídá migracím", () => {
    const all = readFileSync("supabase/vse-najednou.sql", "utf8");
    for (const file of migrations) expect(all, `Spusť "npm run sql" kvůli ${file}`).toContain(sql(file).trim());
  });
  it("vse-najednou doplní databázi z každého stavu, ve kterém mohla zůstat, a zachová data", async () => {
    const all = readFileSync("supabase/vse-najednou.sql", "utf8");
    const schema = async (at: PGlite) => (await at.query(`select table_name, column_name, data_type from information_schema.columns where table_schema = 'public' order by 1, 2`)).rows;
    const expected = await schema(db);
    for (let done = 0; done <= migrations.length; done++) {
      const fresh = new PGlite();
      await fresh.exec(SUPABASE);
      for (const file of migrations.slice(0, done)) await fresh.exec(sql(file));
      if (done) await fresh.exec(`insert into auth.users (id) values ('${ANNA}'); insert into public.list_items (id, user_id, name, category) values (gen_random_uuid(), '${ANNA}', 'Chléb', 'bakery')`);
      await fresh.exec(all);
      await fresh.exec(all);
      expect(await schema(fresh), `po ${done} migracích`).toEqual(expected);
      expect((await fresh.query(TRIGGERS)).rows).toHaveLength(6);
      expect((await fresh.query("select 1 from public.list_items")).rows).toHaveLength(done ? 1 : 0);
      await fresh.close();
    }
  }, 60_000);
});
