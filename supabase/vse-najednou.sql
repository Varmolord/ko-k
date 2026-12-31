-- Vygenerováno z supabase/migrations příkazem "npm run sql", neupravuj ručně.
-- Vlož celý soubor do Supabase: SQL Editor, New query, Run. Doplní jen to, co chybí, a data nechá být.

-- 20261223170000_accounts.sql
do $kontrola$ begin if to_regclass('public.profiles') is null then execute $migrace$
-- Fáze 2: účet, chuťový profil, souhlasy a nákupní seznam.
-- Každá tabulka má RLS a výslovné GRANTy. Nepřihlášený (anon) nemá přístup nikam.

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nickname text check (char_length(nickname) <= 60),
  language text check (language in ('cs', 'en')),
  city text check (char_length(city) <= 80),
  goals text[] not null default '{}' check (goals <@ array['save', 'healthy', 'protein', 'quick', 'discover']),
  tastes jsonb not null default '{}' check (jsonb_typeof(tastes) = 'object' and pg_column_size(tastes) < 1000),
  likes jsonb not null default '[]' check (jsonb_typeof(likes) = 'array' and jsonb_array_length(likes) <= 100 and pg_column_size(likes) < 40000),
  dislikes jsonb not null default '[]' check (jsonb_typeof(dislikes) = 'array' and jsonb_array_length(dislikes) <= 100 and pg_column_size(dislikes) < 40000),
  monthly_budget integer check (monthly_budget between 0 and 1000000),
  household_size smallint check (household_size between 1 and 20),
  stores text[] not null default '{}' check (cardinality(stores) <= 30 and pg_column_size(stores) < 4000),
  loyalty_cards boolean not null default false,
  deal_alerts boolean not null default false,
  onboarded_at timestamptz,
  created_at timestamptz not null default now()
);

-- Alergie a diety jsou citlivé údaje. Mají vlastní tabulku, aby šly po odvolání
-- souhlasu smazat celé, a bez verze souhlasu je nejde uložit.
create table public.health_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  allergies text[] not null default '{}' check (allergies <@ array[
    'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soy', 'milk',
    'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs']),
  diets text[] not null default '{}' check (diets <@ array['vegetarian', 'vegan', 'glutenFree', 'lactoseFree']),
  consent_version text not null check (char_length(consent_version) between 1 and 20),
  consented_at timestamptz not null
);

-- Záznam souhlasů. Jen se přidává, poslední řádek daného druhu platí.
create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('terms', 'marketing', 'health')),
  granted boolean not null,
  version text not null check (char_length(version) between 1 and 20),
  created_at timestamptz not null default now()
);
create index consents_user_kind on public.consents (user_id, kind, id desc);

create table public.list_items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  category text not null check (category in ('produce', 'dairy', 'bakery', 'pantry', 'snacks', 'drinks', 'household', 'other')),
  quantity smallint not null default 1 check (quantity between 1 and 99),
  store text check (char_length(store) <= 60),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index list_items_user on public.list_items (user_id, created_at);

alter table public.profiles enable row level security;
alter table public.health_profiles enable row level security;
alter table public.consents enable row level security;
alter table public.list_items enable row level security;

create policy "vlastní profil" on public.profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "vlastní alergie" on public.health_profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "číst vlastní souhlasy" on public.consents for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "přidat vlastní souhlas" on public.consents for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "vlastní seznam" on public.list_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.profiles, public.health_profiles, public.consents, public.list_items from anon, authenticated;
grant select, insert, update, delete on public.profiles, public.health_profiles, public.list_items to authenticated;
-- Čas souhlasu určuje databáze, uživatel ho nemůže podvrhnout ani přepsat.
grant select, insert (user_id, kind, granted, version) on public.consents to authenticated;

-- Souhlasy zaškrtnuté při registraci e-mailem se zapíšou hned při vzniku účtu.
-- Účet přes Google nebo Apple je nemá, aplikace se na podmínky zeptá po přihlášení.
create function public.record_signup_consents() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ->> 'terms_version' is not null then
    insert into public.consents (user_id, kind, granted, version)
    values (new.id, 'terms', true, left(new.raw_user_meta_data ->> 'terms_version', 20));
    if new.raw_user_meta_data ->> 'marketing' = 'true' then
      insert into public.consents (user_id, kind, granted, version)
      values (new.id, 'marketing', true, left(new.raw_user_meta_data ->> 'terms_version', 20));
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.record_signup_consents() from public, anon, authenticated;
create trigger record_signup_consents after insert on auth.users
  for each row execute function public.record_signup_consents();

-- Úplné smazání vlastního účtu. Ostatní tabulky uklidí "on delete cascade".
create function public.delete_own_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
$migrace$; end if; end $kontrola$;

-- 20261228200000_ai_limits.sql
do $kontrola$ begin if to_regclass('public.ai_usage') is null then execute $migrace$
-- Fáze 3: denní limity AI, aby nikdo cizí nevyčerpal kredit.
-- Tabulka nemá žádné GRANTy ani pravidla, sahá na ni jen funkce níže.

create table public.ai_usage (
  day date not null default current_date,
  subject text not null check (char_length(subject) <= 80),
  used integer not null default 0,
  primary key (day, subject)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Započítá jeden dotaz a vrátí, jestli se ještě vejde do limitu.
-- Hosté mají vlastní společný strop, takže přihlášeným kredit nevyčerpají.
create function public.consume_ai_quota(guest_key text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  is_user constant boolean := auth.uid() is not null;
  own constant text := case when is_user then auth.uid()::text else 'guest:' || left(coalesce(guest_key, 'unknown'), 64) end;
  own_limit constant integer := case when is_user then 20 else 3 end;
  total constant text := case when is_user then 'all:users' else 'all:guests' end;
  total_limit constant integer := case when is_user then 240 else 60 end;
  n integer;
begin
  delete from public.ai_usage where day < current_date - 1;
  insert into public.ai_usage as u (subject, used) values (own, 1)
    on conflict (day, subject) do update set used = u.used + 1 returning used into n;
  if n > own_limit then return false; end if;
  insert into public.ai_usage as u (subject, used) values (total, 1)
    on conflict (day, subject) do update set used = u.used + 1 returning used into n;
  return n <= total_limit;
end $$;
revoke execute on function public.consume_ai_quota(text) from public;
grant execute on function public.consume_ai_quota(text) to anon, authenticated;

-- Smazání účtu uklidí i dnešní počítadlo.
create or replace function public.delete_own_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from public.ai_usage where subject = auth.uid()::text;
  delete from auth.users where id = auth.uid();
end $$;
$migrace$; end if; end $kontrola$;

-- 20261228220000_list_item_uses.sql
do $kontrola$ begin if true then execute $migrace$
-- Ke kterým jídlům je položka seznamu potřeba a kolik: [{ "dish", "amount", "unit" }].
-- Platí pro ni stávající RLS i práva tabulky list_items.
alter table public.list_items add column if not exists uses jsonb not null default '[]'
  check (jsonb_typeof(uses) = 'array' and jsonb_array_length(uses) <= 20 and pg_column_size(uses) < 8000);
notify pgrst, 'reload schema';
$migrace$; end if; end $kontrola$;

-- 20261229090000_wallet.sql
do $kontrola$ begin if to_regclass('public.wallet_items') is null then execute $migrace$
-- Fáze 5: peněženka a hlasy o kupónech.
-- Karty i slevy ukládá aplikace celé zašifrované (AES-256-GCM), databáze zná jen druh položky.
create table public.wallet_items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('card', 'coupon')),
  secret text not null check (secret like 'v1.%' and char_length(secret) <= 16000),
  created_at timestamptz not null default now()
);
create index wallet_items_user on public.wallet_items (user_id, created_at);

-- Jeden hlas na účet a kupón. Kdo jak hlasoval, vidí jen on sám.
create table public.coupon_votes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  coupon_id text not null check (char_length(coupon_id) between 1 and 120),
  worked boolean not null,
  created_at timestamptz not null default now(),
  primary key (user_id, coupon_id)
);
create index coupon_votes_coupon on public.coupon_votes (coupon_id);

alter table public.wallet_items enable row level security;
alter table public.coupon_votes enable row level security;
create policy "vlastní peněženka" on public.wallet_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "vlastní hlasy" on public.coupon_votes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.wallet_items, public.coupon_votes from anon, authenticated;
grant select, insert, update, delete on public.wallet_items, public.coupon_votes to authenticated;

-- Součty hlasů pro všechny, bez toho, kdo hlasoval.
create function public.coupon_vote_counts(ids text[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(coupon_id, jsonb_build_object('worked', worked, 'failed', failed)), '{}'::jsonb)
  from (
    select coupon_id, count(*) filter (where v.worked) as worked, count(*) filter (where not v.worked) as failed
    from public.coupon_votes v where coupon_id = any (ids[1:200]) group by coupon_id
  ) s
$$;
revoke execute on function public.coupon_vote_counts(text[]) from public;
grant execute on function public.coupon_vote_counts(text[]) to anon, authenticated;
$migrace$; end if; end $kontrola$;

-- 20261229120000_list_sharing.sql
do $kontrola$ begin if to_regclass('public.list_sync') is null then execute $migrace$
-- Fáze 6: živá synchronizace a sdílení nákupního seznamu odkazem.
create table public.list_sync (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- Náhodné jméno kanálu, kterým zařízení dostanou zprávu "něco se změnilo". Data po něm nejdou.
  channel uuid not null default gen_random_uuid(),
  -- 256 bitů náhody. Kdo ho má, smí seznam číst i měnit. null = nesdílí se.
  share_token text unique check (share_token ~ '^[A-Za-z0-9_-]{43}$'),
  created_at timestamptz not null default now()
);
alter table public.list_sync enable row level security;
create policy "vlastní sdílení" on public.list_sync for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
revoke all on public.list_sync from anon, authenticated;
grant select, insert, update on public.list_sync to authenticated;

-- Jediná cesta ke sdílenému seznamu bez účtu. Bez platného tokenu vrátí null.
-- Vydá jen položky, nikdy komu seznam patří.
create function public.shared_list_sync(token text, save jsonb, remove uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  owner uuid;
  live uuid;
begin
  select s.owner_id, s.channel into owner, live from public.list_sync s
    where s.share_token = token and char_length(token) = 43;
  if owner is null then
    return null;
  end if;
  if jsonb_typeof(save) <> 'array' or jsonb_array_length(save) > 500 or cardinality(remove) > 500 then
    raise exception 'too many items' using errcode = '22023';
  end if;
  delete from public.list_items i where i.user_id = owner and i.id = any (remove);
  insert into public.list_items (id, user_id, name, category, quantity, store, done, uses)
    select (x ->> 'id')::uuid, owner, x ->> 'name', x ->> 'category', (x ->> 'quantity')::smallint,
           x ->> 'store', (x ->> 'done')::boolean, coalesce(x -> 'uses', '[]'::jsonb)
    from jsonb_array_elements(save) x
  on conflict (id) do update set
    name = excluded.name, category = excluded.category, quantity = excluded.quantity,
    store = excluded.store, done = excluded.done, uses = excluded.uses
    where list_items.user_id = owner;
  if (select count(*) from public.list_items i where i.user_id = owner) > 500 then
    raise exception 'list is full' using errcode = '22023';
  end if;
  return jsonb_build_object('channel', live, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'category', i.category, 'quantity', i.quantity,
                                        'store', i.store, 'done', i.done, 'uses', i.uses) order by i.created_at, i.id)
    from public.list_items i where i.user_id = owner), '[]'::jsonb));
end $$;
revoke execute on function public.shared_list_sync(text, jsonb, uuid[]) from public;
grant execute on function public.shared_list_sync(text, jsonb, uuid[]) to anon, authenticated;
$migrace$; end if; end $kontrola$;

-- 20261229200000_hardening.sql
do $kontrola$ begin if true then execute $migrace$
-- Zpevnění: přesnější limit AI, stropy počtu řádků a kontrola množství u položek seznamu.
-- Projde bez ohledu na to, které předchozí migrace už proběhly, a jde spustit opakovaně.
-- Když jsi některou z předchozích spustil až po téhle, spusť tuhle znovu.

-- Vyčerpaný společný limit už nezakládá nové řádky a odmítnutý dotaz společný limit neubírá.
-- Dřív šlo voláním přímo přes API s náhodnými klíči tabulku plnit bez omezení.
create or replace function public.consume_ai_quota(guest_key text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  is_user constant boolean := auth.uid() is not null;
  own constant text := case when is_user then auth.uid()::text else 'guest:' || left(coalesce(guest_key, 'unknown'), 64) end;
  own_limit constant integer := case when is_user then 20 else 3 end;
  total constant text := case when is_user then 'all:users' else 'all:guests' end;
  total_limit constant integer := case when is_user then 240 else 60 end;
begin
  delete from public.ai_usage where day < current_date - 1;
  insert into public.ai_usage (subject) values (total) on conflict (day, subject) do nothing;
  -- Zámek řádku: souběžné dotazy se seřadí za sebe, takže se nad limit nedostane ani jeden.
  perform 1 from public.ai_usage where day = current_date and subject = total and used < total_limit for update;
  if not found then return false; end if;
  insert into public.ai_usage as u (subject, used) values (own, 1)
    on conflict (day, subject) do update set used = u.used + 1 where u.used < own_limit;
  if not found then return false; end if;
  update public.ai_usage set used = used + 1 where day = current_date and subject = total;
  return true;
end $$;
revoke execute on function public.consume_ai_quota(text) from public;
grant execute on function public.consume_ai_quota(text) to anon, authenticated;

-- Strop řádků na účet. Aplikace ho hlídá taky, přímé volání API ji ale obejde.
create or replace function public.check_row_limit() returns trigger
language plpgsql set search_path = '' as $$
declare
  over boolean;
begin
  execute format(
    'select exists (select 1 from (select distinct user_id from added) a where (select count(*) from %I.%I t where t.user_id = a.user_id) > %s)',
    tg_table_schema, tg_table_name, tg_argv[0]::integer) into over;
  if over then
    raise exception 'too many rows' using errcode = '54000';
  end if;
  return null;
end $$;
revoke execute on function public.check_row_limit() from public, anon, authenticated;

-- "uses" smí mít jen tvar, který aplikace umí přečíst. Kdo má odkaz na sdílený seznam, zapisuje i mimo aplikaci.
create or replace function public.valid_uses(uses jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(uses) <> 'array' then false else not exists (
    select 1 from jsonb_array_elements(uses) u
    where not coalesce(case
      when jsonb_typeof(u) <> 'object' or jsonb_typeof(u -> 'dish') <> 'string' or jsonb_typeof(u -> 'amount') <> 'number' then false
      else char_length(btrim(u ->> 'dish')) between 1 and 60 and u ->> 'unit' in ('g', 'ml', 'pcs')
        and (u ->> 'amount')::numeric > 0 and (u ->> 'amount')::numeric <= 1000000
    end, false)
  ) end
$$;

do $$
declare
  cap record;
begin
  for cap in select * from (values ('list_items', 1000), ('wallet_items', 600), ('coupon_votes', 5000), ('consents', 1000)) as c (name, rows) loop
    continue when to_regclass('public.' || cap.name) is null;
    execute format('drop trigger if exists row_limit on public.%I', cap.name);
    execute format(
      'create trigger row_limit after insert on public.%I referencing new table as added for each statement execute function public.check_row_limit(%L)',
      cap.name, cap.rows);
  end loop;

  -- "not valid": staré řádky nekontroluje, takže migrace projde vždy. Nové zápisy už hlídá.
  if exists (select 1 from pg_catalog.pg_attribute where attrelid = to_regclass('public.list_items') and attname = 'uses' and not attisdropped) then
    alter table public.list_items drop constraint if exists list_items_uses_shape;
    alter table public.list_items add constraint list_items_uses_shape check (public.valid_uses(uses)) not valid;
  end if;
end $$;
notify pgrst, 'reload schema';
$migrace$; end if; end $kontrola$;

-- 20261229220000_lists_and_history.sql
do $kontrola$ begin if true then execute $migrace$
-- Víc nákupních seznamů, ceny u položek a historie nákupů.
-- Jde spustit opakovaně. Potřebuje předchozí migrace, nejsnáz vše naráz přes supabase/vse-najednou.sql.
do $$ begin
  if to_regclass('public.list_sync') is null or to_regprocedure('public.valid_uses(jsonb)') is null then
    raise exception 'Nejdřív spusť předchozí migrace: sdílení (list_sharing) a zpevnění (hardening).';
  end if;
end $$;

-- Další seznamy vedle hlavního. Hlavní seznam řádek nemá, jeho položky mají list_id null.
create table if not exists public.lists (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  -- Stejná pravidla jako u hlavního seznamu v list_sync. null = nesdílí se.
  share_token text unique check (share_token ~ '^[A-Za-z0-9_-]{43}$'),
  created_at timestamptz not null default now(),
  unique (user_id, id)
);
alter table public.lists enable row level security;
drop policy if exists "vlastní seznamy" on public.lists;
create policy "vlastní seznamy" on public.lists for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.lists from anon, authenticated;
grant select, insert, update, delete on public.lists to authenticated;

alter table public.list_items add column if not exists list_id uuid;
-- Cena, kterou člověk zadal nebo převzal z porovnávače. null = neuvedeno.
alter table public.list_items add column if not exists price numeric(8, 2) check (price between 0 and 100000);
-- Klíč s user_id: položka nejde zařadit do cizího seznamu. Se seznamem zmizí i jeho položky.
alter table public.list_items drop constraint if exists list_items_list;
alter table public.list_items add constraint list_items_list
  foreign key (user_id, list_id) references public.lists (user_id, id) on delete cascade;
create index if not exists list_items_list on public.list_items (user_id, list_id);

-- Dokončené nákupy.
create table if not exists public.purchases (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bought_on date not null,
  list_name text check (char_length(list_name) <= 40),
  store text check (char_length(store) <= 60),
  -- Kolik člověk opravdu zaplatil. null = neuvedeno.
  total numeric(9, 2) check (total between 0 and 1000000),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 500 and pg_column_size(items) < 200000),
  created_at timestamptz not null default now()
);
create index if not exists purchases_user on public.purchases (user_id, bought_on desc, created_at desc);
alter table public.purchases enable row level security;
drop policy if exists "vlastní nákupy" on public.purchases;
create policy "vlastní nákupy" on public.purchases for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.purchases from anon, authenticated;
grant select, insert, update, delete on public.purchases to authenticated;

drop trigger if exists row_limit on public.lists;
create trigger row_limit after insert on public.lists referencing new table as added
  for each statement execute function public.check_row_limit('20');
drop trigger if exists row_limit on public.purchases;
create trigger row_limit after insert on public.purchases referencing new table as added
  for each statement execute function public.check_row_limit('2000');

-- Společné jádro sdílení: čte a mění jen položky jednoho seznamu. Volat ho smí jen funkce, které ověřily přístup.
create or replace function public.sync_one_list(owner uuid, target uuid, save jsonb, remove uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if jsonb_typeof(save) <> 'array' or jsonb_array_length(save) > 500 or cardinality(remove) > 500 then
    raise exception 'too many items' using errcode = '22023';
  end if;
  delete from public.list_items i
    where i.user_id = owner and i.list_id is not distinct from target and i.id = any (remove);
  insert into public.list_items (id, user_id, list_id, name, category, quantity, store, done, uses, price)
    select (x ->> 'id')::uuid, owner, target, x ->> 'name', x ->> 'category', (x ->> 'quantity')::smallint,
           x ->> 'store', (x ->> 'done')::boolean, coalesce(x -> 'uses', '[]'::jsonb), (x ->> 'price')::numeric
    from jsonb_array_elements(save) x
  on conflict (id) do update set
    name = excluded.name, category = excluded.category, quantity = excluded.quantity,
    store = excluded.store, done = excluded.done, uses = excluded.uses, price = excluded.price
    where list_items.user_id = owner and list_items.list_id is not distinct from target;
  if (select count(*) from public.list_items i where i.user_id = owner and i.list_id is not distinct from target) > 500 then
    raise exception 'list is full' using errcode = '22023';
  end if;
  return jsonb_build_object('channel', (select s.channel from public.list_sync s where s.owner_id = owner), 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'category', i.category, 'quantity', i.quantity,
                                        'store', i.store, 'done', i.done, 'uses', i.uses, 'price', i.price) order by i.created_at, i.id)
    from public.list_items i where i.user_id = owner and i.list_id is not distinct from target), '[]'::jsonb));
end $$;
revoke execute on function public.sync_one_list(uuid, uuid, jsonb, uuid[]) from public, anon, authenticated;

-- Odkaz vydá a změní jen ten jeden seznam, ke kterému patří. O ostatních se z něj nikdo nedozví.
create or replace function public.shared_list_sync(token text, save jsonb, remove uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  owner uuid;
  target uuid;
begin
  if char_length(token) is distinct from 43 then
    return null;
  end if;
  select s.owner_id into owner from public.list_sync s where s.share_token = token;
  if owner is null then
    select l.user_id, l.id into owner, target from public.lists l where l.share_token = token;
  end if;
  if owner is null then
    return null;
  end if;
  return public.sync_one_list(owner, target, save, remove);
end $$;
revoke execute on function public.shared_list_sync(text, jsonb, uuid[]) from public;
grant execute on function public.shared_list_sync(text, jsonb, uuid[]) to anon, authenticated;
notify pgrst, 'reload schema';
$migrace$; end if; end $kontrola$;

-- 20261229230000_list_members.sql
do $kontrola$ begin if true then execute $migrace$
-- Sdílení seznamu s konkrétním uživatelem aplikace. Jde spustit opakovaně, potřebuje předchozí migraci (lists_and_history).
do $$ begin
  if to_regclass('public.lists') is null then
    raise exception 'Nejdřív spusť migraci lists_and_history.';
  end if;
end $$;

-- Podle jména jde najít jen toho, kdo si to sám zapnul.
alter table public.profiles add column if not exists findable boolean not null default false;

create table if not exists public.list_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- null = hlavní seznam
  list_id uuid,
  -- Pozvánka e-mailem neprozradí, jestli účet existuje. Po přijetí se e-mail smaže a zůstane jen label.
  email text check (char_length(email) <= 254),
  member_id uuid references auth.users (id) on delete cascade,
  -- Jak pozvaného vidí majitel seznamu.
  label text not null check (char_length(label) between 1 and 254),
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  check (email is not null or member_id is not null),
  check (not accepted or member_id is not null),
  foreign key (owner_id, list_id) references public.lists (user_id, id) on delete cascade
);
create index if not exists list_members_owner on public.list_members (owner_id);
create index if not exists list_members_member on public.list_members (member_id);
create index if not exists list_members_email on public.list_members (email);
alter table public.list_members enable row level security;
drop policy if exists "pozvaní na moje seznamy" on public.list_members;
create policy "pozvaní na moje seznamy" on public.list_members for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
-- Zvát jde jen přes funkci níž, jinak by si majitel mohl zapsat rovnou přijatou pozvánku.
revoke all on public.list_members from anon, authenticated;
grant select, delete on public.list_members to authenticated;

-- Hledání podle začátku jména: jen kdo to zapnul, nejvýš 5 lidí a bez e-mailu.
create or replace function public.find_people(query text) returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.nickname from public.profiles p
  where p.findable and p.user_id <> auth.uid() and char_length(btrim(query)) >= 3
    and starts_with(lower(p.nickname), lower(btrim(query)))
  order by p.nickname, p.user_id limit 5
$$;
revoke execute on function public.find_people(text) from public, anon;
grant execute on function public.find_people(text) to authenticated;

-- Odpověď je stejná, ať účet s tím e-mailem existuje, nebo ne.
create or replace function public.invite_to_list(list uuid, to_email text, person uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  mail constant text := lower(btrim(to_email));
  who text;
begin
  if me is null or (mail is null) = (person is null) then
    raise exception 'invalid invite' using errcode = '22023';
  end if;
  if person is not null then
    select p.nickname into who from public.profiles p where p.user_id = person and p.findable and p.user_id <> me;
    if who is null then raise exception 'invalid invite' using errcode = '22023'; end if;
  elsif mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or mail = (select lower(u.email) from auth.users u where u.id = me) then
    raise exception 'invalid invite' using errcode = '22023';
  end if;
  -- Souběžné pozvánky jednoho majitele se seřadí za sebe, aby neobešly strop.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text, 0));
  if (select count(*) from public.list_members m where m.owner_id = me) >= 50 then
    raise exception 'too many rows' using errcode = '54000';
  end if;
  insert into public.list_members (owner_id, list_id, email, member_id, label)
    select me, list, mail, person, coalesce(who, mail)
    where not exists (
      select 1 from public.list_members m
      where m.owner_id = me and m.list_id is not distinct from list and (m.member_id = person or m.label = mail));
end $$;
revoke execute on function public.invite_to_list(uuid, text, uuid) from public, anon;
grant execute on function public.invite_to_list(uuid, text, uuid) to authenticated;

-- Které pozvánky patří přihlášenému: podle účtu, nebo podle jeho ověřeného e-mailu.
create or replace function public.my_memberships() returns setof public.list_members
language sql stable security definer set search_path = '' as $$
  select m.* from public.list_members m
  where m.owner_id <> auth.uid() and (m.member_id = auth.uid() or (m.member_id is null and m.email =
    (select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null)))
$$;
revoke execute on function public.my_memberships() from public, anon, authenticated;

-- Seznamy sdílené se mnou i čekající pozvánky. Jméno majitele, nebo jeho e-mail, když jméno nemá.
create or replace function public.lists_shared_with_me() returns table (id uuid, name text, owner text, accepted boolean)
language sql stable security definer set search_path = '' as $$
  select m.id, l.name, coalesce(nullif(btrim(p.nickname), ''), u.email), m.accepted
  from public.my_memberships() m
  join auth.users u on u.id = m.owner_id
  left join public.lists l on l.id = m.list_id
  left join public.profiles p on p.user_id = m.owner_id
  order by m.created_at limit 100
$$;
revoke execute on function public.lists_shared_with_me() from public, anon;
grant execute on function public.lists_shared_with_me() to authenticated;

-- Přijetí, odmítnutí i pozdější odchod ze seznamu.
create or replace function public.answer_invite(invite uuid, accept boolean) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.my_memberships() m where m.id = invite) then return false; end if;
  if accept then
    update public.list_members m set accepted = true, member_id = auth.uid(), email = null where m.id = invite;
  else
    delete from public.list_members m where m.id = invite;
  end if;
  return true;
end $$;
revoke execute on function public.answer_invite(uuid, boolean) from public, anon;
grant execute on function public.answer_invite(uuid, boolean) to authenticated;

-- Čtení a změny seznamu, ke kterému mě majitel přizval a já to přijal. Jinak null.
create or replace function public.member_list_sync(membership uuid, save jsonb, remove uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  found_row public.list_members;
begin
  select * into found_row from public.list_members m
    where m.id = membership and m.accepted and m.member_id = auth.uid();
  if found_row.id is null then return null; end if;
  return public.sync_one_list(found_row.owner_id, found_row.list_id, save, remove);
end $$;
revoke execute on function public.member_list_sync(uuid, jsonb, uuid[]) from public, anon;
grant execute on function public.member_list_sync(uuid, jsonb, uuid[]) to authenticated;
notify pgrst, 'reload schema';
$migrace$; end if; end $kontrola$;

-- 20261229235000_card_images.sql
do $kontrola$ begin if true then execute $migrace$
-- Karta v peněžence může mít vlastní obrázek. Ukládá se zašifrovaný spolu s ní, proto potřebuje víc místa.
-- Jde spustit opakovaně.
do $$ begin
  if to_regclass('public.wallet_items') is null then
    raise exception 'Nejdřív spusť migraci wallet.';
  end if;
end $$;
alter table public.wallet_items drop constraint if exists wallet_items_secret_check;
alter table public.wallet_items add constraint wallet_items_secret_check check (secret like 'v1.%' and char_length(secret) <= 40000);
$migrace$; end if; end $kontrola$;

-- 20261229235500_recipes.sql
do $kontrola$ begin if true then execute $migrace$
-- Uložené recepty. Jde spustit opakovaně, potřebuje předchozí migrace (hardening).
do $$ begin
  if to_regprocedure('public.check_row_limit()') is null then
    raise exception 'Nejdřív spusť migraci hardening.';
  end if;
end $$;
create table if not exists public.recipes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  -- Suroviny, odkaz a poznámka tak, jak je zná aplikace. Tvar hlídá její schéma při zápisu i čtení.
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 60000),
  saved_at timestamptz not null default now()
);
create index if not exists recipes_user on public.recipes (user_id, saved_at desc);
alter table public.recipes enable row level security;
drop policy if exists "vlastní recepty" on public.recipes;
create policy "vlastní recepty" on public.recipes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.recipes from anon, authenticated;
grant select, insert, update, delete on public.recipes to authenticated;
drop trigger if exists row_limit on public.recipes;
create trigger row_limit after insert on public.recipes referencing new table as added
  for each statement execute function public.check_row_limit('300');
notify pgrst, 'reload schema';
$migrace$; end if; end $kontrola$;

-- 20261230080000_shared_prices.sql
do $kontrola$ begin if true then execute $migrace$
-- Ceny z účtenek, které se uživatel rozhodl sdílet. Jde spustit opakovaně, potřebuje předchozí migrace (accounts, hardening).
do $$ begin
  if to_regclass('public.consents') is null or to_regprocedure('public.check_row_limit()') is null then
    raise exception 'Nejdřív spusť migrace accounts a hardening.';
  end if;
end $$;

-- Sdílení cen je samostatný souhlas, dá se kdykoli odvolat.
alter table public.consents drop constraint if exists consents_kind_check;
alter table public.consents add constraint consents_kind_check check (kind in ('terms', 'marketing', 'health', 'prices'));

create or replace function public.shares_prices() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select c.granted from public.consents c where c.user_id = auth.uid() and c.kind = 'prices' order by c.id desc limit 1), false)
$$;
revoke execute on function public.shares_prices() from public, anon;
grant execute on function public.shares_prices() to authenticated;

create table if not exists public.shared_prices (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Ze kterého nákupu cena je. Se smazaným nákupem zmizí i ona. Ostatní ho nevidí.
  purchase_id uuid not null,
  code text not null check (code ~ '^[0-9]{8,14}$'),
  price numeric(9, 2) not null check (price > 0 and price <= 20000),
  -- Jen známé obchody. Volný text by někdo mohl zneužít k psaní vzkazů ostatním.
  store text not null check (store in ('Albert', 'Billa', 'COOP', 'Globus', 'Kaufland', 'Lidl', 'Penny', 'Tesco', 'dm', 'Rossmann', 'Teta', 'Žabka', 'Makro', 'Hruška')),
  branch text check (char_length(branch) between 2 and 60 and branch !~* 'www|http|@|[<>:;]'),
  bought_on date not null check (bought_on >= date '2026-01-01'),
  discounted boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, code, store, bought_on)
);
create index if not exists shared_prices_code on public.shared_prices (code, bought_on desc);
create index if not exists shared_prices_purchase on public.shared_prices (user_id, purchase_id);
alter table public.shared_prices enable row level security;
drop policy if exists "číst vlastní sdílené ceny" on public.shared_prices;
create policy "číst vlastní sdílené ceny" on public.shared_prices for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "smazat vlastní sdílené ceny" on public.shared_prices;
create policy "smazat vlastní sdílené ceny" on public.shared_prices for delete to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "sdílet se souhlasem" on public.shared_prices;
create policy "sdílet se souhlasem" on public.shared_prices for insert to authenticated
  with check ((select auth.uid()) = user_id and (select public.shares_prices()) and bought_on between current_date - 60 and current_date + 1);
revoke all on public.shared_prices from anon, authenticated;
grant select, insert, delete on public.shared_prices to authenticated;
drop trigger if exists row_limit on public.shared_prices;
create trigger row_limit after insert on public.shared_prices referencing new table as added
  for each statement execute function public.check_row_limit('10000');

-- Co vidí ostatní: výrobek, cena, obchod, pobočka a den. Kdo cenu zapsal, se nedozví nikdo.
-- Cenu, která se od ostatních liší víc než dvakrát, neukáže, dokud ji nepotvrdí ještě někdo.
create or replace function public.community_prices(codes text[])
returns table (code text, price numeric, store text, branch text, bought_on date, discounted boolean, reports integer)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select distinct on (p.user_id, p.code, p.store) p.user_id, p.code, p.price, p.store, p.branch, p.bought_on, p.discounted
    from public.shared_prices p
    where p.code = any (codes[1:60]) and p.bought_on > current_date - 180
    order by p.user_id, p.code, p.store, p.bought_on desc, p.id desc
  ), judged as (
    select m.*, o.others, o.mid, o.agree
    from mine m cross join lateral (
      select count(distinct x.user_id) as others,
             percentile_cont(0.5) within group (order by x.price) as mid,
             count(distinct x.user_id) filter (where abs(x.price - m.price) <= m.price * 0.1) as agree
      from mine x where x.code = m.code and x.user_id <> m.user_id
    ) o
  )
  select distinct on (j.code, j.store) j.code, j.price, j.store, j.branch, j.bought_on, j.discounted, (j.agree + 1)::integer
  from judged j
  where j.others = 0 or j.agree > 0 or j.price between j.mid * 0.5 and j.mid * 2
  order by j.code, j.store, j.bought_on desc, j.agree desc
$$;
revoke execute on function public.community_prices(text[]) from public;
grant execute on function public.community_prices(text[]) to anon, authenticated;
notify pgrst, 'reload schema';
$migrace$; end if; end $kontrola$;

-- 20261230100000_goals_and_brands.sql
do $kontrola$ begin if true then execute $migrace$
-- Víc cílů (bez zbytečné chemie, zhubnout, nabrat, recomp) a oblíbené značky.
alter table public.profiles drop constraint if exists profiles_goals_check;
alter table public.profiles add constraint profiles_goals_check
  check (goals <@ array['save', 'healthy', 'protein', 'quick', 'discover', 'nontoxic', 'lose', 'gain', 'recomp']);
alter table public.profiles add column if not exists brands jsonb not null default '[]';
alter table public.profiles drop constraint if exists profiles_brands_check;
alter table public.profiles add constraint profiles_brands_check
  check (jsonb_typeof(brands) = 'array' and jsonb_array_length(brands) <= 50 and pg_column_size(brands) < 10000);
$migrace$; end if; end $kontrola$;

-- 20261231180000_pantry.sql
do $kontrola$ begin if true then execute $migrace$
-- Spíž: co má člověk doma. Jde spustit opakovaně, potřebuje předchozí migrace (hardening).
do $$ begin
  if to_regprocedure('public.check_row_limit()') is null then
    raise exception 'Nejdřív spusť migraci hardening.';
  end if;
end $$;
create table if not exists public.pantry (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  expires date,
  -- Množství, místo a druh data tak, jak je zná aplikace. Tvar hlídá její schéma při zápisu i čtení.
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 4000)
);
create index if not exists pantry_user on public.pantry (user_id, expires);
alter table public.pantry enable row level security;
drop policy if exists "vlastní spíž" on public.pantry;
create policy "vlastní spíž" on public.pantry for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.pantry from anon, authenticated;
grant select, insert, update, delete on public.pantry to authenticated;
drop trigger if exists row_limit on public.pantry;
create trigger row_limit after insert on public.pantry referencing new table as added
  for each statement execute function public.check_row_limit('700');
notify pgrst, 'reload schema';
$migrace$; end if; end $kontrola$;

select 'Hotovo, databáze je aktuální.' as vysledek;
