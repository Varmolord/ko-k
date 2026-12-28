# Zapnutí AI

AI rozepisuje jídla, která nemají vestavěný recept, a radí podle chuti. Bez ní aplikace funguje dál s vestavěnými recepty a tipy.

1. V Supabase v **SQL Editoru** spusť jednou `supabase/migrations/20261228200000_ai_limits.sql`. Bez téhle tabulky se AI nezavolá.
2. Na Vercelu nic dalšího nastavovat nemusíš, AI Gateway pozná projekt sama. Jinde vyplň `AI_GATEWAY_API_KEY`.
3. Ve Vercelu v části **AI Gateway** aktivuj bezplatný kredit. Vercel k tomu vyžaduje platební kartu. Pak si nastav rozpočet.

Model změníš proměnnou `AI_MODEL`. Výchozí je `google/gemini-2.5-flash-lite`, záložní `openai/gpt-5-mini`.

## Limity na den
| Kdo | Dotazů | Všichni dohromady |
| --- | --- | --- |
| host | 3 | 60 |
| přihlášený | 20 | 240 |

Čísla jsou ve funkci `consume_ai_quota`.

## Co AI dostane
- Jídlo: jen jeho název.
- Chuť: text, cíle, chutě a to, co uživatel má a nemá rád.
- Kupón: fotku nebo vložený text. Aplikace je neukládá. Karty se do AI neposílají, kód z nich čte zařízení.
- Nikdy: jméno, e-mail, město, alergie a diety. Alergie hlídá kód až nad odpovědí (`src/lib/allergens.ts`).
