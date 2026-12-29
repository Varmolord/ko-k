-- Výběr výrobků prodávaných v Česku z hromadného exportu Open Food Facts a Open Beauty Facts (ODbL).
-- Spouští .github/workflows/katalog.yml. Výstup čte scripts/katalog.mjs.
install httpfs; load httpfs;
set http_retries = 8; set http_retry_wait_ms = 2000; set http_timeout = 600;
copy (
  select 'food' as db, code, lang, product_name, brands, quantity, categories_tags, allergens_tags, traces_tags, stores_tags,
    nutriscore_grade, unique_scans_n, completeness, list_filter(images, lambda i: starts_with(i.key, 'front')) as images
  from read_parquet('https://huggingface.co/datasets/openfoodfacts/product-database/resolve/main/food.parquet')
  where list_contains(countries_tags, 'en:czech-republic') and coalesce(obsolete, false) = false
) to 'katalog-food.json' (format json);
copy (
  select 'beauty' as db, code, lang, product_name, brands, quantity, categories_tags, null as allergens_tags, null as traces_tags, stores_tags,
    null as nutriscore_grade, unique_scans_n, completeness, list_filter(images, lambda i: starts_with(i.key, 'front')) as images
  from read_parquet('https://huggingface.co/datasets/openfoodfacts/product-database/resolve/main/beauty.parquet')
  where list_contains(countries_tags, 'en:czech-republic')
) to 'katalog-beauty.json' (format json);
