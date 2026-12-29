// Spojí obrázky ze složky art/ do public/art.svg a vypíše jejich názvy do src/lib/art-names.ts.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const names = readdirSync("art").filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4)).sort();
const symbols = names.map((name) => {
  const svg = readFileSync(`art/${name}.svg`, "utf8").trim();
  const [, viewBox] = /viewBox="([^"]+)"/.exec(svg);
  return `<symbol id="${name}" viewBox="${viewBox}">${svg.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</symbol>`;
});
writeFileSync("public/art.svg", `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join("")}</svg>\n`);
writeFileSync("src/lib/art-names.ts", `// Vytvořil scripts/build-art.mjs, neupravovat ručně.\nexport const artNames = [\n${names.map((n) => `  "${n}",`).join("\n")}\n] as const;\n`);
console.log(`${names.length} obrázků`);
