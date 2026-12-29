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
