import type { CompareItem } from "./schemas";
import { normalizeText } from "./text";

/**
 * Z čeho věc je, podle názvu a parametrů od obchodu. Čteme jen to, co tam opravdu stojí:
 * mlčení obchodu neznamená, že výrobek plast nebo PFAS nemá.
 */
export const materialKeys = ["steel", "glass", "castIron", "ceramic", "wood", "titanium", "copper", "silicone", "aluminium", "plastic", "nonstick"] as const;
export type Material = (typeof materialKeys)[number];
export const materialClaims = ["pfasFree", "bpaFree", "plasticFree"] as const;
export type MaterialClaim = (typeof materialClaims)[number];

const patterns: Record<Material, RegExp> = {
  steel: /nerez|stainless|\binox\b|\b18\/(8|10)\b/, glass: /\bsklo\b|\bsklen|\bglass\b|borosilik/, castIron: /litin|cast iron/, ceramic: /keramick|keramik|\bceramic|porcelan|kamenin/,
  wood: /\bdrev(o|a|en|em)|bambus|\bwood|\bbamboo|\bdub(ov|u\b)|\bbukov|olivov\S* drev/, titanium: /\btitan(u|ov|ium)?\b/, copper: /\bmed(i|en)\b|\bmeden|mosaz|\bcopper|\bbrass/, silicone: /silik/, aluminium: /hlinik|alumini/,
  plastic: /\bplast|polypropyl|polyethyl|polykarbon|polycarbon|polyamid|\bnylon|\babs\b|tritan|melamin|\bpvc\b|\bpp\b/, nonstick: /teflon|\bptfe\b|\bpfas\b|\bpfoa\b|neprilnav|non-?stick/,
};
const free = "(?:bez|neobsahuj\\S*|free of|without|no)\\s+(?:\\S+\\s+){0,2}?";
const claims: Record<MaterialClaim, RegExp> = {
  pfasFree: new RegExp(`${free}pfas\\S*|\\bpfas[- ]?free\\b`), bpaFree: new RegExp(`${free}bpa\\b|\\bbpa[- ]?free\\b`), plasticFree: new RegExp(`${free}plast\\S*|\\bplastic[- ]?free\\b`),
};
/** "Bez teflonu" není teflon. "Bez PFOA" ale o ostatních PFAS nic neříká, proto se bere jen jako nic. */
const denied = new RegExp(`${free}(?:pfas|pfoa|ptfe|teflon|bpa|plast|hlinik|nikl)\\S*(?:\\s*(?:,|a|and|ani|/)\\s*(?:pfas|pfoa|ptfe|teflon\\S*|bpa|plast\\S*|hlinik\\S*))*|\\b(?:pfas|pfoa|ptfe|bpa|plastic)[- ]?free\\b`, "g");

export type Materials = { has: Material[]; claims: MaterialClaim[] };

export function materialsIn(text: string): Materials {
  const plain = normalizeText(text);
  const rest = plain.replace(denied, " ");
  return { has: materialKeys.filter((m) => patterns[m].test(rest)), claims: materialClaims.filter((c) => claims[c].test(plain)) };
}

/** Parametry, které o materiálu nic neříkají, ale plastem nebo sklem se v nich mluví: třeba "Balení". */
const irrelevant = /balen|obal|package|vhodn|suitable|indukc|deska/;
const about = (item: Pick<CompareItem, "name" | "extra">) => [item.name, ...item.extra.filter((e) => !irrelevant.test(normalizeText(e.name))).map((e) => `${e.name}: ${e.value}`)].join("; ");

export const materialsOf = (item: Pick<CompareItem, "name" | "extra">): Materials => materialsIn(about(item));

const points: Record<Material, number> = { steel: 100, glass: 100, castIron: 100, ceramic: 95, wood: 95, titanium: 95, copper: 80, silicone: 65, aluminium: 50, plastic: 30, nonstick: 0 };
/** 0–100 pro cíl "bez zbytečné chemie". Rozhoduje nejhorší uvedený materiál, null = obchod materiál neuvádí. */
export function materialFit({ has, claims: said }: Materials): number | null {
  if (!has.length) return null;
  const all = has.map((m) => (m === "nonstick" && said.includes("pfasFree") ? 60 : points[m]));
  return Math.round(Math.min(...all) * 0.75 + (all.reduce((a, b) => a + b, 0) / all.length) * 0.25);
}

/** Věci do kuchyně, u kterých na materiálu záleží. Klíč vede na radu v překladech. */
const advice = [
  ["coffee", /kavovar|espress|presso|french ?press|moka|coffee (maker|machine)/], ["kettle", /konvic|kettle/], ["pan", /panev|panv|hrnec|hrnce|rendlik|\bpan\b|\bpot\b|skillet/],
  ["spoon", /varec|naberac|obracec|stern|spatula|ladle|wooden spoon/], ["bottle", /\blahev|\blahv|termosk|termohrn|\bbottle\b/], ["box", /\bdoz(a|y|icka)|krabick|food container/], ["board", /prkenk|prkynk|cutting board/],
] as const;
export type MaterialAdvice = (typeof advice)[number][0];
export const adviceFor = (query: string): MaterialAdvice | null => advice.find(([, pattern]) => pattern.test(normalizeText(query)))?.[0] ?? null;
