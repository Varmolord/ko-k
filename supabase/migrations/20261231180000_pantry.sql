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
