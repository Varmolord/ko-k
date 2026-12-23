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
