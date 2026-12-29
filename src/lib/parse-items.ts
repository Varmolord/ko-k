import { categoryFor } from "./art";
import type { Category } from "./schemas";
import { normalizeText } from "./text";

export type ParsedItem = { name: string; quantity: number };
const MAX_ITEMS = 100;

/** Tvary po množství ("500 g mouky") a název, pod kterým věc na seznam patří. Co tu není, zůstane, jak to člověk napsal. */
const forms = new Map(
  Object.entries({
    mouka: "mouky", mléko: "mléka", cukr: "cukru", máslo: "másla", sýr: "sýra sýrů", šunka: "šunky", salám: "salámu salámy", brambory: "brambor",
    jablka: "jablek", banány: "banánů", pomeranče: "pomerančů", mrkev: "mrkve mrkví", cibule: "cibulí", česnek: "česneku česneky", rajčata: "rajčat",
    okurky: "okurek", papriky: "paprik", citrony: "citronů citrónů", vejce: "vajec", vajíčka: "vajíček", rohlíky: "rohlíků", housky: "housek",
    chleba: "chlebů chleby", jogurty: "jogurtů", jogurt: "jogurtu", smetana: "smetany smetan", tvaroh: "tvarohu tvarohy", voda: "vody vod", pivo: "piva piv",
    víno: "vína vín", džus: "džusu džusy", káva: "kávy", čaj: "čaje čajů", olej: "oleje olejů", rýže: "rýží", těstoviny: "těstovin", sůl: "soli", maso: "masa",
    "mleté maso": "mletého masa", "kuřecí maso": "kuřecího masa", "hovězí maso": "hovězího masa", "vepřové maso": "vepřového masa",
    ořechy: "ořechů", houby: "hub", žampiony: "žampionů", jahody: "jahod", borůvky: "borůvek", hrozny: "hroznů", čokoláda: "čokolády čokolád",
    fazole: "fazolí", čočka: "čočky", med: "medu", špenát: "špenátu",
  }).flatMap(([name, list]) => (name.includes(" ") ? [list] : list.split(" ")).map((form) => [form, name] as const)),
);
const plainForms = new Map([...forms].reverse().map(([form, name]) => [normalizeText(form), name]));
const base = (text: string) => forms.get(text.toLowerCase()) ?? plainForms.get(normalizeText(text)) ?? null;

const units: [RegExp, string][] = [
  [/^(g|gr|gram\p{L}*)$/iu, "g"], [/^(dkg|dag|dk|deka|deko)$/iu, "dkg"], [/^(kg|kil[oa]|kilogram\p{L}*)$/iu, "kg"],
  [/^ml$/iu, "ml"], [/^cl$/iu, "cl"], [/^dl$/iu, "dl"], [/^(l|litr\p{L}*|liters?|litres?)$/iu, "l"],
];
const unitOf = (word: string) => units.find(([pattern]) => pattern.test(word))?.[1] ?? null;

const PIECES = "(?:ks|kus[yů]?|krát|balení|bal|balíčk[yů]|pcs|packs?)";
const leading = new RegExp(`^(\\d{1,2})\\s*(?:×\\s*|x(?:\\s+|(?=\\d))|${PIECES}\\.?\\s+)(.+)$`, "iu");
const trailing = new RegExp(`^(.+?)[\\s:(–-]+(?:(\\d{1,2})\\s*(?:x|×|${PIECES}\\.?)|[x×]\\s?(\\d{1,2}))\\)?$`, "iu");
/** "7 Days" ani "3 v 1" nejsou počty. */
const notCount = /^(v|in|days|up|%)(\s|$)/iu;

function parseOne(text: string): ParsedItem {
  const before = leading.exec(text);
  const after = before ? null : trailing.exec(text);
  const count = Number(before?.[1] ?? after?.[2] ?? after?.[3] ?? 0);
  const quantity = count || 1;
  const name = count ? (before?.[2] ?? after?.[1] ?? text).trim() : text;

  const amount = /^(\d+(?:[.,]\d+)?|půl|čtvrt)\s*(\p{L}+)\.?\s+(.+)$/iu.exec(name);
  const unit = amount && unitOf(amount[2]!);
  if (amount && unit) {
    const known = base(amount[3]!) ?? (categoryFor(amount[3]!) && !/\s/.test(amount[3]!) ? amount[3]! : null);
    const value = { půl: "0,5", čtvrt: "0,25" }[amount[1]!.toLowerCase()] ?? amount[1]!;
    // Neznámý tvar neskloňujeme: "500 g hladké mouky" zůstane celé.
    return { quantity, name: known ? `${known} ${value} ${unit}` : name };
  }
  const bare = !count ? /^(\d{1,2})\s+(\p{L}.*)$/u.exec(name) : null;
  if (bare && Number(bare[1]) > 0 && !notCount.test(bare[2]!)) return { quantity: Number(bare[1]), name: base(bare[2]!) ?? bare[2]! };
  return { quantity, name: count ? (base(name) ?? name) : name };
}

/** Odrážky, čtverečky a číslování ze zkopírovaných poznámek. */
const bullet = /^\s*(?:[-–—*•·▪◦☐☑✓✔]+|\[[ x]?\]|\d{1,2}[.)](?=\s+\D))\s*/i;

/** "mléko, 2x chleba, 500 g mouky" → položky s počtem. Desetinná čárka nic nedělí. */
export function parseItems(text: string): ParsedItem[] {
  if (/^\s*https?:\/\/\S+\s*$/.test(text)) return [{ name: text.trim(), quantity: 1 }];
  return text
    .replace(/(\d),(?=\d)/g, "$1\u0001")
    .split(/[\n\r;]|,(?![^()\n]*\))/)
    .flatMap((part) => {
      let line = part.replaceAll("\u0001", ",").trim();
      while (bullet.test(line)) line = line.replace(bullet, "");
      line = line.replace(/[\s.]+$/, "").replace(/\s+/g, " ");
      // "Nákup:" je nadpis, ne zboží.
      if (!/[\p{L}\p{N}]/u.test(line) || line.endsWith(":")) return [];
      const item = parseOne(line);
      return [{ ...item, name: item.name.slice(0, 80).trim() }];
    })
    .slice(0, MAX_ITEMS);
}

/** Oddělení podle názvu i v jiném tvaru: "hladké mouky" je pořád mouka. */
export const guessCategory = (name: string): Category | null =>
  categoryFor(name) ?? categoryFor(name.split(/\s+/).map((w) => base(w) ?? w).join(" "));
