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
