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
