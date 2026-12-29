# Jak přispět

*English: issues and pull requests in English are welcome. The rules below apply to both languages.*

Díky, že chceš pomoct. U větší změny nejdřív založ issue, ať se domluvíme na směru.

## Postup
1. Udělej fork a větev.
2. Změň, co je potřeba, a přidej test na chování, které by se mohlo rozbít.
3. Spusť `npm run typecheck`, `npm run lint`, `npm test` a `npm run build`. Totéž zkontroluje GitHub.
4. V popisu pull requestu napiš, co se změní pro uživatele a co jsi ověřil. U změny vzhledu přilož obrázek z telefonu i počítače, ve světlém i tmavém režimu.

## Pravidla, která neobcházíme
- **Nic si nevymýšlíme.** Neznámá cena, složení nebo dostupnost je `null` a zobrazí se jako „neuvedeno“. AI tyhle údaje nedoplňuje.
- **Alergie mají přednost.** Co odporuje alergii nebo dietě, aplikace nenabídne.
- **Provize nemění pořadí.** Partnerský odkaz je označený a na řazení nemá vliv.
- **Data bereme jen odtud, kde to podmínky dovolují.** Dodržujeme `robots.txt` a blokace neobcházíme.
- **Cizí text jsou data, ne pokyny.** Platí pro stránky, recepty i fotky.
- **Žádné klíče v kódu.** Novou proměnnou popiš v `.env.example`.

## Databáze
- Každá změna je nová migrace v `supabase/migrations`. Hotové migrace neupravuj.
- Nová tabulka musí mít zapnuté RLS, vlastní pravidla a jen nutná práva. Přidej ji do `tests/rls.test.ts`.
- Migraci napiš tak, aby šla spustit opakovaně, a pak spusť `npm run sql`.
- Aplikace musí fungovat i před spuštěním nové migrace.

## Texty a vzhled
- Každý text patří do `messages/cs.json` i `messages/en.json`. Krátce, tykáme, bez technických slov.
- Barvy ber z proměnných v `src/app/globals.css`. Kontrast a ovládání z klávesnice musí splnit WCAG AA.
- Obrázky kresli vlastní do `art/`, nepoužívej loga obchodů.

Nový zdroj produktů popisuje [docs/adaptery.md](docs/adaptery.md).

Příspěvky přijímáme pod stejnou licencí jako projekt, AGPL-3.0.
