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
