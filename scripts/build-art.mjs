// Spojí obrázky ze složky art/ do public/art.svg a vypíše jejich názvy do src/lib/art-names.ts.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const names = readdirSync("art").filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4)).sort();
const symbols = names.map((name) => {
  const svg = readFileSync(`art/${name}.svg`, "utf8").trim();
  const [, viewBox] = /viewBox="([^"]+)"/.exec(svg);
  return `<symbol id="${name}" viewBox="${viewBox}">${svg.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</symbol>`;
});
const sprite = `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join("")}</svg>\n`;
const version = createHash("sha256").update(sprite).digest("hex").slice(0, 8);
writeFileSync("public/art.svg", sprite);
writeFileSync("src/lib/art-names.ts", `// Vytvořil scripts/build-art.mjs, neupravovat ručně.\nexport const artNames = [\n${names.map((n) => `  "${n}",`).join("\n")}\n] as const;\n\n/** Otisk obrázků. Adresa s ním smí zůstat v prohlížeči napořád, po změně obrázků bude jiná. */\nexport const artVersion = "${version}";\n`);
console.log(`${names.length} obrázků`);
