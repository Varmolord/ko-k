# Košík

Open-source aplikace pro chytré nákupy. Nastavíš, co máš a nemáš rád, a aplikace ti připraví nákupní seznam podle jídla nebo chuti.

Hotové jsou fáze 1 až 6: kostra, účet, nákup s AI, porovnávač skutečných produktů, peněženka na karty a slevy, sdílený seznam a offline režim.
Veřejné kupóny jsou smyšlené, dokud nepřipojíš zdroj podle [docs/kupony.md](docs/kupony.md).

## Spuštění

Potřebuješ Node.js 22.12 nebo novější.

```bash
npm install
npm run dev
```

Aplikace poběží na http://localhost:3000. Bez proměnných prostředí běží bez účtů a data drží v prohlížeči.
Účty zapneš podle [docs/supabase.md](docs/supabase.md), AI podle [docs/ai.md](docs/ai.md).

| Příkaz | Co dělá |
| --- | --- |
| `npm run typecheck` | kontrola typů (TypeScript strict) |
| `npm run lint` | ESLint |
| `npm test` | testy výpočtů, překladů a RLS (Postgres běží v paměti) |
| `npm run build` | produkční sestavení |

## Kde co je

- `messages/` české a anglické texty
- `src/lib/` výpočty bez UI: ceny, skóre, filtr alergenů, stav slev
- `src/lib/schemas.ts` Zod schémata, `null` znamená „neuvedeno“
- `src/lib/foods.ts` slovník surovin, jejich kategorie a alergeny
- `src/lib/recipes.ts` vestavěné recepty a výpočet nákupu
- `src/lib/allergens.ts` hlídání alergenů a diet v textu
- `src/lib/ai.ts` volání AI a limity
- `src/lib/open-food-facts.ts` hledání skutečných produktů
- `src/app/ucet/actions.ts` všechny zápisy do účtu, validované přes Zod
- `src/lib/guest-store.ts` data hosta v prohlížeči
- `supabase/migrations/` tabulky, RLS a souhlasy
- `src/lib/providers/` zdroje produktů pro porovnávač, návod v [docs/adaptery.md](docs/adaptery.md)
- `src/lib/safe-fetch.ts` stahování cizích stránek s ochranou proti SSRF
- `src/lib/wallet-crypto.ts` a `src/lib/guest-wallet.ts` šifrování peněženky v účtu a v prohlížeči
- `src/lib/list-sync.ts` synchronizace seznamu a fronta změn bez internetu
- `src/app/api/seznam/` ukládání seznamu, vlastního i sdíleného odkazem
- `public/sw.js` service worker, `src/features/offline/` stránka bez internetu
- `src/lib/cards.ts` pravidla pro karty, odmítá platební karty a doklady
- `src/lib/deals.ts` kdy se sleva smí započítat do ceny
- `src/lib/coupon-draft.ts` kontrola slev přečtených AI
- `src/lib/coupon-providers/` zdroje veřejných kupónů
- `src/data/samples.ts` smyšlené kupóny a ukázky v porovnávači
- `src/features/` jednotlivé sekce
- `src/components/shelf/` kreslené obaly
- `src/components/ui/` komponenty shadcn/ui
- `src/app/globals.css` barvy a písmo pro oba motivy

## Data

Skutečné produkty pocházejí z [Open Food Facts](https://world.openfoodfacts.org) pod licencí ODbL, fotky pod CC BY-SA.
Do naší databáze je neukládáme, drží se den v odděleném cache.

## Licence

AGPL-3.0. Soubor LICENSE a pravidla pro přispívání přibudou ve Fázi 7.
