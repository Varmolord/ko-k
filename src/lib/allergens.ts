import type { Allergen, Diet } from "./schemas";
import { dietWords, hiddenAllergens } from "./hidden-allergens";
import { normalizeText } from "./text";

/**
 * Pozná alergeny z názvu nebo složení. Je to pojistka navíc k údajům z databáze
 * a od AI: může produkt jen vyřadit, nikdy ho neoznačí za bezpečný.
 */
const patterns: Record<Allergen, RegExp> = {
  gluten: /\bmouk|psenic|zitn|jecm|spald|\bchleb|rohlik|housk|knedl|testovin|spaget|nudl|strouhank|bulgur|kuskus|krupic|susenk|\bpizz|baget|\bpiv[oa]\b|lasagn|penne|toust|oves|ovsen|sojova omack|flour|wheat|\brye\b|barley|bread|\bpasta\b|noodle|\boats?\b|oatmeal|couscous|cracker|cookie|biscuit|\bbeer\b|dumpling|seitan|soy sauce/,
  crustaceans: /krevet|\bkrab|humr|shrimp|prawn|\bcrab|lobster|kari past|curry past/,
  eggs: /vejc|vajec|vajic|\beggs?\b|majonez|mayo/,
  fish: /\bryb|losos|tunak|\btresk|sardink|ancovic|\bkapr\b|pstruh|makrel|\bfish|salmon|\btuna|\bcod\b|anchov|trout|kimchi/,
  peanuts: /arasid|burak|bursk|peanut/,
  soy: /soj|tofu|tempeh|edamame|\bsoy|\bmiso\b/,
  milk: /mlek|mlec|smetan|\bmasl|jogurt|skyr|tvaroh|\bsyr(y|u|em|ovy|ovou|ek|ky)?\b|kefir|mozzarel|parmaz|parmez|\bfeta|eidam|goud|hermelin|\bniva|ricott|mascarpon|syrovatk|laktoz|\bmilk|butter|cheese|yogh?urt|\bcream|whey|quark/,
  nuts: /orech|orisk|mandl|kesu|pistac|pekan|almond|walnut|hazelnut|cashew|pecan|macadam|\bnuts?\b|marcipan|marzipan|pesto|pralin|nugat|nougat/,
  celery: /celer|bujon|vyvar|\bstock\b|broth|bouillon/,
  mustard: /horcic|mustard/,
  sesame: /sezam|tahin|sesame|hum+us/,
  sulphites: /siricit|sulphit|sulfit|\bvin[oa]\b|\bwine|susene merunk|dried apricot/,
  lupin: /lupin|vlci bob/,
  molluscs: /slavk|skeble|chobotnic|kalamar|ustric|mussel|\bclam|squid|octopus|oyster/,
};

/** Spojení, která znějí jako mléko, ořech nebo lepek, ale nejsou jím. */
const lookalikes: Partial<Record<Allergen, RegExp>> = {
  milk: /(kokosov|ovesn|sojov|mandlov|ryzov)\S* (mlek|smetan|jogurt)\S*|(kakaov|arasidov|mandlov|kokosov|bambuck)\S* masl\S*|(coconut|oat|soy|almond|rice) (milk|cream|yogh?urt)|(peanut|cocoa|almond|shea) butter|mlecn\S* zel\S*/g,
  nuts: /muskatov\S* or\S*|kokosov\S* or\S*|nutmeg|coconut/g,
  gluten: /(sezamov\S*|rajcatov\S*|olivov\S*|arasidov\S*|kari|curry|miso) past\S*|(ryzov|kukuricn|pohankov|cizrnov|bezlepkov)\S* (mouk|testovin|nudl|chleb|strouhank)\S*|gluten[- ]free \S+|(rice|corn|buckwheat|chickpea) flour|bezlepkov\S*|rice noodles?/g,
};

export function allergensInText(text: string): Allergen[] {
  const plain = normalizeText(text);
  const hidden = hiddenAllergens(text);
  return (Object.keys(patterns) as Allergen[]).filter((a) => {
    if (hidden.includes(a)) return true;
    const skip = lookalikes[a];
    return patterns[a].test(skip ? plain.replace(skip, " ") : plain);
  });
}

const meat = /hovez|veprov|telec|\bkure|kurec|\bmaso|\bmasa|masov|mlete maso|slanin|sunk|salam|\bparek|\bparky|klobas|jatr|drstk|kruti|kachn|\bhus[aiy]|jehnec|kralic|zverin|zelatin|vyvar|\bbeef|\bpork|chicken|bacon|\bham\b|sausage|\bmeat|\bmince|turkey|\bduck|\blamb|\bveal|\bliver|tripe|gelatin/;
const honey = /\bmed\b|medov|\bhoney/;

/** Diety, kterým potravina podle názvu, složení a alergenů odporuje. */
export function dietConflicts(text: string, allergens: readonly Allergen[]): Diet[] {
  const plain = normalizeText(dietWords(text));
  const has = (...list: Allergen[]) => list.some((a) => allergens.includes(a));
  const animal = meat.test(plain) || has("fish", "crustaceans", "molluscs");
  const conflicts: Diet[] = [];
  if (animal) conflicts.push("vegetarian");
  if (animal || has("milk", "eggs") || honey.test(plain)) conflicts.push("vegan");
  if (has("gluten")) conflicts.push("glutenFree");
  if (has("milk") && !/bezlaktoz|lactose[- ]free/.test(plain)) conflicts.push("lactoseFree");
  return conflicts;
}
