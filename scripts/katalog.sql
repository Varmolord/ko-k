-- Výběr výrobků prodávaných v Česku z hromadného exportu Open Food Facts (ODbL).
-- Spouští .github/workflows/katalog.yml. Výstup čte scripts/katalog.mjs.
copy (
  select code, lang, product_name, brands, quantity, categories_tags, allergens_tags, traces_tags, stores_tags,
    nutriscore_grade, unique_scans_n, completeness, list_filter(images, lambda i: starts_with(i.key, 'front')) as images
  from read_parquet('food.parquet')
  where list_contains(countries_tags, 'en:czech-republic') and coalesce(obsolete, false) = false
) to 'katalog-food.json' (format json);
-- Poslední cena v Kč, kterou k výrobku někdo opsal z cenovky nebo účtenky (Open Prices, ODbL).
copy (
  select product_code as code, price, strftime(date, '%Y-%m-%d') as date, coalesce(location_osm_brand, location_osm_name) as store, price_per = 'KILOGRAM' as per_kg, price_is_discounted as discounted
  from read_parquet('prices.parquet')
  where currency = 'CZK' and product_code is not null and duplicate_of is null and price > 0 and date > current_date - 365 and date <= current_date
  qualify row_number() over (partition by product_code order by date desc, id desc) = 1
) to 'katalog-ceny.json' (format json);
