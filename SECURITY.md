# Bezpečnost

## Jak nahlásit chybu
Pošli ji soukromě přes [GitHub Security Advisories](https://github.com/Varmolord/ko-k/security/advisories/new), prosím ne jako veřejné issue.
Napiš, co se stane, jak to zopakovat a koho se to týká. Do hlášení nedávej skutečné osobní údaje ani cizí data.
Košík vyvíjí jeden člověk ve volném čase a odměny nevyplácí. Opravuje se jen aktuální verze ve větvi `main`.

## Co je v rozsahu
- kód v tomhle repozitáři: přístup k cizím datům (RLS, sdílený seznam), přihlášení, šifrování peněženky
- načítání cizích stránek (SSRF, zahlcení), XSS, obcházení limitů AI
- filtr alergií: když aplikace nabídne něco, co profil zakazuje, ber to jako bezpečnostní chybu

## Co v rozsahu není
- služby třetích stran: Supabase, Vercel, Open Food Facts, weby obchodů. Chyby v nich hlas jim.
- zkoušení na cizích účtech, zahlcování a automatické skenování nasazené aplikace. Spusť si vlastní kopii podle README.
- veřejný (publishable) klíč Supabase ve stránce. Je tam schválně, data chrání RLS.
- kdo má odkaz na sdílený seznam, může ho číst i měnit. Majitel může odkaz kdykoliv zrušit.

## Pro provozovatele
Limity hostů se počítají podle adresy. Mimo Vercel spouštěj aplikaci za vlastní proxy, která do `x-forwarded-for` připisuje adresu návštěvníka. Bez ní si ji může každý vymyslet.

---

# Security

Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/Varmolord/ko-k/security/advisories/new), not in a public issue. Include the impact and the steps to reproduce, and no real personal data. This is a one-person project with no bug bounty. Only the latest `main` is supported.

**In scope:** code in this repository, including data access (RLS, shared lists), sign-in, wallet encryption, fetching of external pages (SSRF, denial of service), XSS, AI quota bypass and allergy filter misses.

**Out of scope:** third-party services (Supabase, Vercel, Open Food Facts, shops), testing against other people's accounts, load testing or scanning of the deployed app, the publishable Supabase key in the page, and the fact that anyone with a shared list link can read and edit that list.
