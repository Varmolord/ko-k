# Odkud se berou produkty a ceny

| Zdroj | Co dává | Stav | Cena |
| --- | --- | --- | --- |
| Open Food Facts | potraviny podle názvu i kódu, fotky, složení, alergeny, Nutri-Score | zapnuté | zdarma |
| Katalog `data/katalog.json` | výběr skoro 16 tisíc českých výrobků z hromadného exportu Open Food Facts pro našeptávání, viz [data/README.md](../data/README.md) | zapnuté, obnovuje se jednou týdně, i s posledními cenami z Open Prices (v prosinci 2026 je jich v Kč jen kolem 500) | zdarma |
| Účtenky uživatelů | cena, obchod, pobočka a datum, jen se souhlasem | zapnuté, tabulka `shared_prices`; cenu, která se liší víc než dvakrát, ukáže až po potvrzení dalším člověkem | zdarma, čtení stojí AI kredit |
| Open Beauty Facts, Open Pet Food Facts, Open Products Facts | drogerie, krmivo a ostatní zboží, jen podle čárového kódu | zapnuté | zdarma |
| Open Prices | ceny v Kč, které lidé opsali z cenovek a účtenek | zapnuté | zdarma |
| Stránka obchodu z vloženého odkazu | údaje, které obchod sám zveřejňuje pro vyhledávače | zapnuté | zdarma |
| Produktové feedy ve formátu Heureka | nabídky, ceny a fotky z obchodů | čeká na `PRODUCT_FEEDS` | podle dohody s obchodem nebo sítí |
| Heureka Bidding Data API | nabídky z více obchodů | není napojené, viz níže | placené |
| Ceny z vlastních nákupů | cena, obchod a datum, které si člověk zapsal | zapnuté | zdarma |
| Kupi.cz | letákové slevy | jen odkazujeme; [podmínky](https://napoveda.seznam.cz/cz/smluvni-podminky/podminky-kupi-cz/) zakazují přebírat obsah i vytěžovat databázi | jen s písemným souhlasem |
| Letáky řetězců | platný leták na webu obchodu | odkazujeme, `src/lib/flyers.ts` | zdarma |

## Pravidla
- Cenu od lidí ukazujeme vždy s datem a jako zapsanou lidmi, nikdy jako aktuální. Po 60 dnech je označená jako starší, po roce se neukáže.
- Chybějící údaj je „neuvedeno“. Do porovnání se ceny od lidí samy nedoplňují.
- Fotky načítá prohlížeč jen ze serverů databází a z domén feedů. Nikam je neukládáme.
- Data jsou pod licencí ODbL, jejich obsah DbCL, fotky pod CC BY-SA 3.0. Zdroj uvádíme u každého produktu.
- Drogerii podle názvu nehledáme. Sesterské databáze na to mají jen staré rozhraní, které jejich dokumentace nedoporučuje.

## Aktuální ceny řetězců (Albert, Billa, Tesco a další)
Prošli jsme to v prosinci 2026. Zdroj, který by dovoloval ukazovat ceny ve veřejné aplikaci, jsme nenašli:
- **Řetězce** veřejné API s cenami nenabízejí. Projekty, které jejich ceny ukazují, je stahují z vnitřních rozhraní webů. Billa navíc oznámila konec vlastního e-shopu k 31. lednu 2026.
- **Hlídač shopů** sleduje z potravin například Tesco, Rohlík, Košík, Lidl a Globus, ale na webu neuvádí licenci ani podmínky pro další použití dat. Je potřeba se zeptat.
- **Open Prices** podmínky splňuje, jsou v něm ale jen ceny, které někdo zapsal.

Proto porovnáváme obchody podle cen z vlastních nákupů člověka, vždy s datem. Jakmile bude svolení nebo feed, přidá se jako další zdroj cen.

## Limity
Open Food Facts dovoluje z jedné adresy 15 dotazů na produkt a 10 hledání za minutu, Open Prices 120 dotazů za minutu. Odpovědi proto držíme v cache (produkty den, ceny 6 hodin). Vyplň `OPERATOR_EMAIL`, posílá se jako kontakt. Při větším provozu se domluv s Open Food Facts nebo použij jejich denní exporty.

## Zapnutí feedů
1. Zaregistruj web jako partner v affiliate síti (například eHUB) nebo napiš přímo obchodu.
2. Požádej o produktový XML feed ve formátu Heureka pro český trh, s cenou v Kč. Ověř, že podmínky dovolují zobrazit ceny a fotky v aplikaci.
3. Nastav proměnnou, víc feedů odděl středníkem:

```
PRODUCT_FEEDS=Obchod|https://www.obchod.cz/feed.xml;Druhý obchod|https://…
PRODUCT_IMAGE_HOSTS=cdn.priklad.cz
```

Čteme `ITEM_ID`, `PRODUCTNAME`, `URL`, `IMGURL`, `IMGURL_ALTERNATIVE`, `PRICE_VAT`, `EAN` a `MANUFACTURER`. Feed musí mít https a nejvýš 25 MB, bere se z něj prvních 50 000 položek. Drží se 6 hodin v paměti serveru, po studeném startu se stáhne znovu. Když se nedaří obnovit, ceny starší než den zmizí. Odkazy jsou vždy označené jako partnerské.

## Proč není napojená Heureka
Detail produktu vrací `GET https://api.heureka.group/v1/bidding/products/{productId}`. Dokumentace popisuje `productId` jen jako identifikátor produktu. Neříká, jak ho získat z adresy na heureka.cz, a neuvádí ani hledání podle názvu. Číslo z adresy by byl odhad a uživatel by mohl vidět ceny jiného zboží. Adaptér proto není a `HEUREKA_API_TOKEN` nic nezapíná. Odkaz na heureka.cz se chová jako každý jiný.

Až to půjde: požádej Heureku o přístup k Bidding Data API a zeptej se na
1. převod adresy produktu na `productId`,
2. svolení ukazovat nabídky ve veřejné aplikaci,
3. cenu a limity.

Potom přidej adaptér podle [adaptery.md](adaptery.md) před obecný `urlProvider`.
