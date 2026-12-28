-- Ke kterým jídlům je položka seznamu potřeba a kolik: [{ "dish", "amount", "unit" }].
-- Platí pro ni stávající RLS i práva tabulky list_items.
alter table public.list_items add column if not exists uses jsonb not null default '[]'
  check (jsonb_typeof(uses) = 'array' and jsonb_array_length(uses) <= 20 and pg_column_size(uses) < 8000);
notify pgrst, 'reload schema';
