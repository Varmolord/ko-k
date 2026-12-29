# Košík

[Česká verze](README.md)

A shopping app that keeps your lists, loyalty cards, deals and purchase history in one place. It runs on phones and computers, and works offline and without an account. The code is open source.

Try it at https://carter-sand.vercel.app. The interface is in Czech and English.

## What it does
- **Lists as folders.** Home, cottage, party. Share each one with someone who has an account, or send a link to anyone. You both see changes right away.
- **Receipts.** Photograph a receipt, check the items and prices, and the purchase is saved. If you like, others can see the prices too, without your name.
- **My recipes.** Save a recipe from a link, photo or text, then put its ingredients on your list with one tap.
- **In the store.** Pick the store and show its card at the checkout with one tap.
- **Prices and history.** Enter what things cost. The app works out what a shop will cost and compares stores based on your own purchases.
- **Reminders.** Once a day it asks about things you buy regularly that are probably running out.
- **Ingredients from a recipe.** From a link, a photo or the name of a dish, scaled to the number of people.
- **Search as you type.** Over 300 everyday ingredients and household items, plus nearly 16,000 real products sold in Czechia. You can browse them by department too.
- **Real products.** Photos, ingredients, allergens and prices recorded by people, from open databases.
- **Wallet.** Cards and deals are encrypted. The app refuses payment cards and ID documents.
- **Allergies and tastes.** The app won't suggest what you can't have.

## What you can rely on
- Prices, discounts and allergens are computed in code. AI isn't allowed to make them up.
- Unknown values are shown as "not stated", and there is no made-up data in the app.
- The app doesn't know the chains' current shelf prices, because nobody offers them openly. See [docs/zdroje-produktu.md](docs/zdroje-produktu.md) (in Czech).
- The app doesn't replace the label. If you have an allergy, always check the packaging.

## Running it
You need Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

The app runs at http://localhost:3000. With no further setup it works without accounts and keeps data in the browser. To turn on accounts, AI or product sources, see [.env.example](.env.example) and the guides in [docs/](docs) (in Czech).

## Development

| Command | What it does |
| --- | --- |
| `npm run typecheck` | type checking |
| `npm run lint` | ESLint |
| `npm test` | tests for calculations, translations and database permissions (Postgres runs in memory) |
| `npm run build` | production build |
| `npm run sql` | combines migrations into `supabase/vse-najednou.sql` |
| `npm run art` | combines the pictures in `art/` |

Want to help? Start with [CONTRIBUTING.md](CONTRIBUTING.md). Report security issues as described in [SECURITY.md](SECURITY.md).

## Licence and data
The code is under [AGPL-3.0](LICENSE). Anyone who runs a modified version publicly must publish its code too.

Products come from [Open Food Facts](https://world.openfoodfacts.org) and its sister databases (ODbL, photos CC BY-SA), prices from [Open Prices](https://prices.openfoodfacts.org) (ODbL).
