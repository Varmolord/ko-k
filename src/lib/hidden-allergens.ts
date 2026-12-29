import type { Allergen } from "./schemas";
import { normalizeText } from "./text";

/**
 * Slova z receptů, která základní pojistka v allergens.ts nezná: skloňované tvary, slovenština
 * a suroviny jako žloutek nebo listové těsto. Stejně jako ona umí surovinu jen vyřadit.
 */
const patterns: Partial<Record<Allergen, RegExp>> = {
  gluten: /\bmuk[ay]\b|\bkroup|\btest[ao]\b|tortill|semolin|\bpanko|piskot|vlock|pastry|\bdough|croissant|crouton|\bkruton|\bfil+o\b|ramen|\budon|gnocch|\bnok[yu]\b|halusk|kroket|worcest|worchest|farro|\bspelt|makaron|fusil|farfal|tagliatel|fettuccin|linguin|tortellin|raviol|vermicel|kolink|\bflek[yu]\b/,
  eggs: /zlout(ek|k)|\bbilek|\bbilk(y|u|em)?\b|yolk|egg ?white|\bvajc|piskot|tatarsk\S* omack|tatark|aioli|hol+an\S* omack|hollandaise|meringue/,
  milk: /\bsyr(a|e|ecku|ecek|ecky)\b|slehack|podmasl|br[iy]n[dz]+|zerve|\blucin|cottage|pudin|pudding|tvaruzk|mliek|smotan|\bghi\b|ghee|ementa|emmenta|cheddar|\bcedar|gruyer|pecorin|parmigian|camembert|\bbrie\b|hal+oumi|philadelphi|fraiche|custard|bil\S* cokolad/,
  fish: /worcest|worchest|sardel|kavia|\bsumec|candat|halibut|\bsled[ea]?\b|zavinac|haddock|sea bass|surimi/,
  crustaceans: /surimi|scampi|langust|garnat/,
  nuts: /lieskov|nutell|amaret/,
  celery: /\bzeler|(polevkov|korenov)\S* zelenin|vegeta\b|podravk|maggi/,
  soy: /teriyaki|hoisin|ponzu|tamari/,
  sesame: /\bc?halv/,
  mustard: /dijon|majonez|mayo/,
  sulphites: /vinn\S* oc(et|t)|balsam|prosecc|\bsekt/,
  peanuts: /satay/,
  molluscs: /\bsepi[ei]|calamar|scallop|hlemyzd/,
};
const glutenFree = /bezlepk|gluten[- ]free/;

export function hiddenAllergens(text: string): Allergen[] {
  const plain = normalizeText(text);
  return (Object.keys(patterns) as Allergen[]).filter((a) => patterns[a]!.test(plain) && !(a === "gluten" && glutenFree.test(plain)));
}

const meat = /\bspek|\bsadl|\blard\b|\bjater\b|\bparku\b|\bparec|slepic|\bkurat|\bkrut(a|y|i|ich)\b|pancet|prosciut|chorizo|steak|panenk|krkovic|\bplec|zeb[ie]r|svickov|rostbif|gothaj|tlacenk|jitrnic|pastik|\bpate\b|bujon|\bstock\b|broth|bouillon|stehn|stehen|kridel|kridl|\bprs(a|ou)\b|bravc|\bribs?\b|worcest|worchest/;

/** Doplní slovo, podle kterého kontrola diet pozná maso a med i v jiném tvaru. */
export function dietWords(text: string): string {
  const plain = normalizeText(text);
  return `${text}${meat.test(plain) ? ", maso" : ""}${/\bmedu\b/.test(plain) ? ", med" : ""}`;
}
