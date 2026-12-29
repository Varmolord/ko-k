# Nastavení Supabase

Bez Supabase aplikace běží v režimu hosta. Účty zapneš takhle.

## 1. Projekt a databáze
1. Na supabase.com založ projekt, region zvol v EU (například Frankfurt).
2. Otevři **SQL Editor**, vlož celý obsah souboru [supabase/vse-najednou.sql](../supabase/vse-najednou.sql) a dej **Run**. Doplní jen to, co chybí, a data nechá být. Po aktualizaci aplikace ho spusť znovu.

Sdílení seznamu používá Realtime (Broadcast). Je zapnutý hned od začátku; v **Realtime > Settings** nech povolený přístup k veřejným kanálům. Když ho vypneš, seznam se dorovná sám každých 15 sekund.

## 2. Adresy
V **Authentication > URL Configuration** nastav:
- **Site URL**: adresa nasazené aplikace, například `https://carter-sand.vercel.app`
- **Redirect URLs**: `https://carter-sand.vercel.app/auth/callback**` a pro vývoj `http://localhost:3000/auth/callback**`

## 3. Proměnné
Ve Vercelu v **Settings > Environment Variables** (a místně v `.env.local`) vyplň podle `.env.example`:
- `SUPABASE_URL` a `SUPABASE_PUBLISHABLE_KEY` z okna **Connect** (fungují i s předponou `NEXT_PUBLIC_`)
- `OPERATOR_NAME` a `OPERATOR_EMAIL`, objeví se v podmínkách a zásadách soukromí

- `WALLET_SECRET` náhodný text aspoň 32 znaků, například ze správce hesel. Šifruje karty a slevy. Ulož si ho i jinam: bez něj už uložené karty nikdo nepřečte.

`SUPABASE_SECRET_KEY` ani `SUPABASE_JWKS_URL` aplikace nepotřebuje, do Vercelu je nedávej. Po změně proměnných spusť nové nasazení.

## 4. E-maily
Vestavěné odesílání Supabase doručuje jen členům tvého týmu a pouští 2 zprávy za hodinu. Stačí na vyzkoušení.
Pro ostatní uživatele nastav vlastní SMTP v **Authentication > Emails > SMTP Settings**.

Výchozí odkaz v e-mailu funguje jen v prohlížeči, kde registrace začala. Aby fungoval kdekoliv,
změň v šablonách odkaz:
- Confirm signup: `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email`
- Reset password: `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery`

## 5. Google a Apple (nepovinné)
1. V **Authentication > Sign In / Providers** zapni poskytovatele a vlož jeho údaje.
2. U Googlu i Applu zadej jako návratovou adresu `https://<projekt>.supabase.co/auth/v1/callback`.
3. Do `NEXT_PUBLIC_AUTH_PROVIDERS` napiš, co je zapnuté: `google` nebo `google,apple`.

Apple vyžaduje placený Apple Developer Program.
