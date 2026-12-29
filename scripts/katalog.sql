-- Výběr výrobků prodávaných v Česku z hromadného exportu Open Food Facts (ODbL).
-- Spouští .github/workflows/katalog.yml. Výstup čte scripts/katalog.mjs.
copy (
  select code, lang, product_name, brands, quantity, categories_tags, allergens_tags, traces_tags, stores_tags,
    nutriscore_grade, unique_scans_n, completeness, list_filter(images, lambda i: starts_with(i.key, 'front')) as images
  from read_parquet('food.parquet')
  where list_contains(countries_tags, 'en:czech-republic') and coalesce(obsolete, false) = false
) to 'katalog-food.json' (format json);
