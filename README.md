# Košík

Open-source aplikace pro chytré nákupy. Hotové jsou **Fáze 1** (kostra) a **Fáze 2** (účet a chuťový profil).
Produkty, ceny, slevy a karty jsou zatím smyšlené ukázky. AI zapojená není.

## Spuštění

Potřebuješ Node.js 22.12 nebo novější.

```bash
npm install
npm run dev
```

Aplikace poběží na http://localhost:3000. Bez proměnných prostředí běží bez účtů a data drží v prohlížeči.
Účty zapneš podle [docs/supabase.md](docs/supabase.md).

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
- `src/lib/foods.ts` slovník surovin a jídel
- `src/app/ucet/actions.ts` všechny zápisy do účtu, validované přes Zod
- `src/lib/guest-store.ts` data hosta v prohlížeči
- `supabase/migrations/` tabulky, RLS a souhlasy
- `src/data/samples.ts` ukázková data, všechna smyšlená
- `src/features/` jednotlivé sekce
- `src/components/shelf/` regál, obaly a cenovky
- `src/components/ui/` komponenty shadcn/ui
- `src/app/globals.css` barvy a písmo pro oba motivy

## Licence

AGPL-3.0. Soubor LICENSE a pravidla pro přispívání přibudou ve Fázi 7.
