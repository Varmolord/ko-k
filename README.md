# Košík

Open-source aplikace pro chytré nákupy. Právě je hotová **Fáze 1**: kostra se všemi sekcemi a ukázkovými daty.
Databáze, přihlášení ani AI zatím zapojené nejsou.

## Spuštění

Potřebuješ Node.js 22.12 nebo novější.

```bash
npm install
npm run dev
```

Aplikace poběží na http://localhost:3000. Fáze 1 nepotřebuje žádné proměnné prostředí.

| Příkaz | Co dělá |
| --- | --- |
| `npm run typecheck` | kontrola typů (TypeScript strict) |
| `npm run lint` | ESLint |
| `npm test` | testy výpočtů a překladů |
| `npm run build` | produkční sestavení |

## Kde co je

- `messages/` české a anglické texty
- `src/lib/` výpočty bez UI: ceny, skóre, filtr alergenů, stav slev
- `src/lib/schemas.ts` Zod schémata, `null` znamená „neuvedeno“
- `src/data/samples.ts` ukázková data, všechna smyšlená
- `src/features/` jednotlivé sekce
- `src/components/shelf/` regál, obaly a cenovky
- `src/components/ui/` komponenty shadcn/ui
- `src/app/globals.css` barvy a písmo pro oba motivy

## Licence

AGPL-3.0. Soubor LICENSE a pravidla pro přispívání přibudou ve Fázi 7.
