-- Karta v peněžence může mít vlastní obrázek. Ukládá se zašifrovaný spolu s ní, proto potřebuje víc místa.
-- Jde spustit opakovaně.
do $$ begin
  if to_regclass('public.wallet_items') is null then
    raise exception 'Nejdřív spusť migraci wallet.';
  end if;
end $$;
alter table public.wallet_items drop constraint if exists wallet_items_secret_check;
alter table public.wallet_items add constraint wallet_items_secret_check check (secret like 'v1.%' and char_length(secret) <= 40000);
