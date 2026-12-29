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
