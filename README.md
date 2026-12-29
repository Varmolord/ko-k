# Košík

[English version](README.en.md)

Nákupní aplikace, která drží seznam, věrnostní karty, slevy a historii nákupů pohromadě. Běží na telefonu i počítači, funguje i bez internetu a bez účtu. Kód je otevřený.

Vyzkoušej ji na https://carter-sand.vercel.app.

## Co umí
- **Seznamy jako složky.** Domácnost, chata, oslava. Každý jde sdílet s člověkem, který má účet, nebo odkazem komukoli. Změny vidíte hned.
- **Nákup v obchodě.** Vybereš obchod a u pokladny ukážeš jeho kartu jedním ťuknutím.
- **Účtenky.** Vyfotíš účtenku, zkontroluješ věci a ceny a nákup se uloží. Když chceš, ceny uvidí i ostatní, bez tvého jména.
- **Moje recepty.** Recept uložíš z odkazu, fotky nebo textu a suroviny z něj dáš na seznam jedním ťuknutím.
- **Ceny a historie.** Zadáš, co kolik stálo. Aplikace spočítá, na kolik nákup vyjde, a podle tvých nákupů porovná obchody.
- **Připomínka.** Jednou denně se zeptá na věci, které kupuješ pravidelně a podle zvyku ti docházejí.
- **Suroviny z receptu.** Z odkazu, z fotky nebo podle názvu jídla, přepočtené na počet lidí.
- **Hledání při psaní.** Přes 300 běžných surovin a věcí do domácnosti a k tomu skoro 16 tisíc skutečných výrobků prodávaných v Česku. Jdou i procházet podle oddělení.
- **Skutečné produkty.** Fotky, složení, alergeny a ceny zapsané lidmi z otevřených databází.
- **Peněženka.** Karty a slevy šifrovaně. Platební karty a doklady aplikace odmítne.
- **Alergie a chutě.** Co nesmíš, ti aplikace nenabídne.

## Čemu můžeš věřit
- Ceny, slevy a alergeny počítá kód. AI si je nesmí vymyslet.
- Neznámý údaj je „neuvedeno“, smyšlená data v aplikaci nejsou.
- Aktuální ceny řetězců aplikace nezná, protože je nikdo otevřeně nenabízí. Podrobně v [docs/zdroje-produktu.md](docs/zdroje-produktu.md).
- Aplikace nenahrazuje etiketu. U alergie si vždycky ověř obal.

## Spuštění
Potřebuješ Node.js 22.12 nebo novější.

```bash
npm install
npm run dev
```

Aplikace poběží na http://localhost:3000. Bez dalšího nastavení funguje bez účtů a data drží v prohlížeči.

| Co chceš zapnout | Návod |
| --- | --- |
| Účty, sdílení a databázi | [docs/supabase.md](docs/supabase.md) |
| AI (fotky, rozpis jídel) | [docs/ai.md](docs/ai.md) |
| Zdroje produktů a cen | [docs/zdroje-produktu.md](docs/zdroje-produktu.md) |
| Zdroj kupónů | [docs/kupony.md](docs/kupony.md) |

Proměnné prostředí popisuje [.env.example](.env.example).

## Vývoj

| Příkaz | Co dělá |
| --- | --- |
| `npm run typecheck` | kontrola typů |
| `npm run lint` | ESLint |
| `npm test` | testy výpočtů, překladů a práv v databázi (Postgres běží v paměti) |
| `npm run build` | produkční sestavení |
| `npm run sql` | složí migrace do `supabase/vse-najednou.sql` |
| `npm run art` | složí obrázky z `art/` |

Kde co je:
- `src/app/` stránky a API, `src/features/` jednotlivé sekce, `src/components/` společné části
- `src/lib/` výpočty a data bez UI
- `messages/` české a anglické texty
- `supabase/migrations/` tabulky, práva (RLS) a funkce
- `docs/` návody a [plán dalších funkcí](docs/plan.md)

Chceš pomoct? Začni v [CONTRIBUTING.md](CONTRIBUTING.md). Bezpečnostní chybu nahlas podle [SECURITY.md](SECURITY.md).

## Licence a data
Kód je pod [AGPL-3.0](LICENSE). Kdo upravenou verzi provozuje veřejně, musí zveřejnit i její kód.

Produkty jsou z [Open Food Facts](https://world.openfoodfacts.org) a sesterských databází (ODbL, fotky CC BY-SA), ceny z [Open Prices](https://prices.openfoodfacts.org) (ODbL).
