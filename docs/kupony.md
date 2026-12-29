# Zdroje kupónů

Kupóny pro záložku Letáky a kupóny dodávají adaptéry v `src/lib/coupon-providers/`. Rozhraní je v `types.ts`.

- `feed.ts` affiliate feed ve formátu JSON

## Připojení feedu
Nastav `COUPON_FEED_URL` (jen https) a `COUPON_FEED_NAME`, který uvidí uživatelé. Feed se načítá jednou za hodinu:

```json
{
  "coupons": [
    {
      "id": "123",
      "store": "Obchod",
      "discount": { "type": "percent", "value": 10 },
      "code": "KOD10",
      "validUntil": "2027-01-31",
      "minPurchase": 500,
      "conditions": "jen online",
      "category": null,
      "url": "https://partner.example/odkaz",
      "verifiedAt": "2026-12-28",
      "affiliate": true
    }
  ]
}
```

`discount.type` je `percent`, `amount` (koruny) nebo `other` s polem `text`. Povinné jsou jen `id`, `store` a `discount`. Neznámý údaj vynech, neodhaduj ho.

Bez feedu se kódy v aplikaci neukazují. Záložka pak jen odkazuje na letáky obchodů, kupóny Lidl Plus a Kupi.cz (`src/lib/flyers.ts`).

## Pravidla
- Obsah kupónových webů nestahujeme. Zdroj musí být určený k předávání.
- Partnerský odkaz se vždy označí. Bez `"affiliate": false` ho za partnerský považujeme.
- Pořadí určuje jen spolehlivost z hlasů, provize do něj nevstupuje.
