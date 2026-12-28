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
