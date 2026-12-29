import type { Allergen } from "./schemas";
import { normalizeText } from "./text";

/**
 * Slova z receptů, která základní pojistka v allergens.ts nezná: skloňované tvary, slovenština
 * a suroviny jako žloutek nebo listové těsto. Stejně jako ona umí surovinu jen vyřadit.
 */
const patterns: Partial<Record<Allergen, RegExp>> = {
  gluten: /\bmuk[ay]\b|\bkroup|\btest[ao]\b|tortill|semolin|\bpanko|piskot|vlock|pastry|\bdough|croissant|crouton|\bkruton|\bfil+o\b|ramen|\budon|gnocch|\bnok[yu]\b|halusk|kroket|worcest|worchest|farro|\bspelt|makaron|fusil|farfal|tagliatel|fettuccin|linguin|tortellin|raviol|vermicel|kolink|\bflek[yu]\b|\bzit[oa]\b|\bslad(u|em|ov\S*)?\b|\bmalt\b|\bkrupk|\bpsenk|koblih|\bbucht|\bvanoc(ka|ky|ce|ku|ek)\b|loupak|oplat(k|ek\b)|pernik|\bdort|\bmusli\b|muesli|granol|muffin|palacink|\bvafl|waffle|pancake|\bcakes?\b|obalovan|breaded/,
  eggs: /zlout(ek|k)|\bbilek|\bbilk(y|u|em)?\b|yolk|egg ?white|\bvajc|piskot|tatarsk\S* omack|tatark|aioli|hol+an\S* omack|hollandaise|meringue|snehov\S* pusink|palacink|pancake|\bvafl|waffle|\bdort|\bcakes?\b|tiramis/,
  milk: /\bsyr(a|e|ecku|ecek|ecky)\b|slehack|podmasl|br[iy]n[dz]+|zerve|\blucin|cottage|pudin|pudding|tvaruzk|mliek|smotan|\bghi\b|ghee|ementa|emmenta|cheddar|\bcedar|gruyer|pecorin|parmigian|camembert|\bbrie\b|hal+oumi|philadelphi|fraiche|custard|bil\S* cokolad|[kc]asein|pomazankov\S* masl|\blatte\b|cap+uc+in|paneer|tiramis|zmrzlin|ice cream|\bpesto\b|palacink|pancake|\bdort/,
  fish: /worcest|worchest|sardel|kavia|\bsumec|candat|halibut|\bsled[ea]?\b|zavinac|haddock|sea ?bass|surimi|matj|krab\S* tycink|crab sticks?|pangas|\bstik[ayu]\b|platys|morsk\S* vlk|her+ing|\buhor|\bokoun|\bsiven|\bjik(ry|er|rami)\b/,
  crustaceans: /surimi|scampi|langust|langoust|garnat|\brac[iy]\b|\brakov\b|crayfish/,
  nuts: /lieskov|nutell|amaret/,
  celery: /\bzeler|(polevkov|korenov)\S* zelenin|vegeta\b|podravk|maggi/,
  soy: /teriyaki|hoisin|ponzu|tamari|\bnatto\b/,
  sesame: /\bc?halv/,
  mustard: /dijon|majonez|mayo/,
  sulphites: /vinn\S* oc(et|t)|balsam|prosecc|\bsekt|burcak/,
  peanuts: /satay|podzemnic/,
  molluscs: /\bsepi[ei]|calamar|scallop|hlemyzd|\bmusl(e|emi|ich)\b/,
};
const glutenFree = /bezlepk|gluten[- ]free/;

export function hiddenAllergens(text: string): Allergen[] {
  const plain = normalizeText(text);
  // Bez háčků a čárek je "sýrová" stejná jako "syrová", proto se sýr hledá v původním textu.
  const cheese = text.normalize("NFC").toLowerCase().includes("sýr");
  return (Object.keys(patterns) as Allergen[]).filter((a) => (patterns[a]!.test(plain) || (a === "milk" && cheese)) && !(a === "gluten" && glutenFree.test(plain)));
}

const meat = /\bspek|\bsadl|\blard\b|\bjater\b|\bparku\b|\bparec|slepic|\bkurat|\bkrut(a|y|i|ich)\b|pancet|prosciut|chorizo|steak|panenk|krkovic|\bplec|zeb[ie]r|svickov|rostbif|gothaj|tlacenk|jitrnic|pastik|\bpate\b|bujon|\bstock\b|broth|bouillon|stehn|stehen|kridel|kridl|\bprs(a|ou)\b|bravc|\bribs?\b|worcest|worchest/;

/** Doplní slovo, podle kterého kontrola diet pozná maso a med i v jiném tvaru. */
export function dietWords(text: string): string {
  const plain = normalizeText(text);
  return `${text}${meat.test(plain) ? ", maso" : ""}${/\bmedu\b/.test(plain) ? ", med" : ""}`;
}
