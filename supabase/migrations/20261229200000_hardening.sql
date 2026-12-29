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
