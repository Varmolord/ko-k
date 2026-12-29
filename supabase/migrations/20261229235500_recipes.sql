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
