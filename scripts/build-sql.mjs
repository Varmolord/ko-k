// Složí všechny migrace do jednoho souboru, který jde vložit do Supabase SQL Editoru a spustit kdykoliv znovu.
// Migraci, která už v databázi je, přeskočí. Spuštění: npm run sql
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const DIR = "supabase/migrations";
/** Podle čeho poznáme, že migrace už proběhla. Bez značky jde spustit opakovaně, a proto běží vždy. */
const marker = {
  accounts: "to_regclass('public.profiles')",
  ai_limits: "to_regclass('public.ai_usage')",
  wallet: "to_regclass('public.wallet_items')",
  list_sharing: "to_regclass('public.list_sync')",
};
const parts = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort().map((file) => {
  const name = file.replace(/^\d+_|\.sql$/g, "");
  const sql = readFileSync(`${DIR}/${file}`, "utf8").trim();
  if (sql.includes("$migrace$")) throw new Error(`${file} obsahuje vyhrazenou značku`);
  const condition = marker[name] ? `if ${marker[name]} is null then` : "if true then";
  return `-- ${file}\ndo $kontrola$ begin ${condition} execute $migrace$\n${sql}\n$migrace$; end if; end $kontrola$;\n`;
});
writeFileSync("supabase/vse-najednou.sql", `-- Vygenerováno z ${DIR} příkazem "npm run sql", neupravuj ručně.
-- Vlož celý soubor do Supabase: SQL Editor, New query, Run. Doplní jen to, co chybí, a data nechá být.

${parts.join("\n")}
select 'Hotovo, databáze je aktuální.' as vysledek;
`);
