-- Víc cílů (bez zbytečné chemie, zhubnout, nabrat, recomp) a oblíbené značky.
alter table public.profiles drop constraint if exists profiles_goals_check;
alter table public.profiles add constraint profiles_goals_check
  check (goals <@ array['save', 'healthy', 'protein', 'quick', 'discover', 'nontoxic', 'lose', 'gain', 'recomp']);
alter table public.profiles add column if not exists brands jsonb not null default '[]';
alter table public.profiles drop constraint if exists profiles_brands_check;
alter table public.profiles add constraint profiles_brands_check
  check (jsonb_typeof(brands) = 'array' and jsonb_array_length(brands) <= 50 and pg_column_size(brands) < 10000);
