// Z výběru Open Food Facts (scripts/katalog.sql) udělá malý katalog pro našeptávání: data/katalog.json.
// Spouští .github/workflows/katalog.yml. Data jsou pod licencí ODbL, viz data/README.md.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

/** Druh zboží podle štítku: oddělení a česká slova, podle kterých ho lidé hledají. Konkrétní štítky mají přednost, jsou v datech poslední. */
const types = Object.entries({
  "produce ovoce": "fresh-fruits fruits apples bananas citrus oranges berries grapes dried-fruits",
  "produce zelenina": "fresh-vegetables vegetables tomatoes potatoes carrots onions salads leaf-vegetables mushrooms",
  "produce bylinky": "fresh-herbs aromatic-herbs",
  "dairy mléko": "milks uht-milks fresh-milks whole-milks semi-skimmed-milks skimmed-milks lactose-free-milk",
  "dairy máslo": "butters", "dairy smetana": "creams sour-creams", "dairy jogurt": "yogurts fruit-yogurts plain-yogurts skyrs greek-style-yogurts",
  "dairy kefír": "kefir fermented-milk-drinks fermented-drinks buttermilks", "dairy tvaroh": "quarks cottage-cheeses fresh-cheeses curd-snacks",
  "dairy sýr": "cheeses hard-cheeses soft-cheeses processed-cheeses cream-cheeses sliced-cheeses cow-cheeses mozzarella blue-veined-cheeses goat-cheeses",
  "dairy dezert": "dairy-desserts puddings refrigerated-desserts", "dairy pomazánka": "margarines vegetable-fats-spreads salted-spreads hummus dips pates vegetable-pates",
  "dairy vejce": "eggs chicken-eggs", "dairy šunka": "hams white-hams prosciutto", "dairy salám": "salami cured-sausages dried-sausages", "dairy párky/klobása": "sausages frankfurters",
  "dairy slanina": "bacon", "dairy uzeniny": "prepared-meats", "dairy maso": "meats beef pork chicken poultries turkey ground-meats meats-and-their-products", "dairy ryba": "fishes salmons smoked-fishes seafood smoked-salmons herrings",
  "dairy tofu": "tofu meat-alternatives meat-analogues tempeh",
  "bakery chléb/pečivo": "breads sliced-breads rye-breads wheat-breads toasts sandwich-breads flatbreads tortillas wraps baguettes buns",
  "bakery sladké pečivo": "cakes pastries pies viennoiseries croissants donuts muffins",
  "pantry těstoviny": "pastas dry-pastas spaghetti noodles instant-noodles gnocchi", "pantry rýže": "rices", "pantry mouka": "flours wheat-flours cereal-flours", "pantry cukr/sladidlo": "sugars sweeteners",
  "pantry olej": "vegetable-oils olive-oils sunflower-oils rapeseed-oils", "pantry ocet": "vinegars balsamic-vinegars", "pantry luštěniny": "legumes lentils beans chickpeas dried-legumes legumes-seeds",
  "pantry konzerva": "canned-foods canned-fishes canned-tunas canned-vegetables canned-meats tunas sardines", "pantry polévka": "soups instant-soups dehydrated-soups broths bouillons",
  "pantry omáčka": "sauces pasta-sauces tomato-sauces curry-sauces soy-sauces pestos", "pantry kečup": "ketchup tomato-ketchup", "pantry hořčice": "mustards", "pantry majonéza/dresink": "mayonnaises salad-dressings dressings",
  "pantry koření": "spices seasonings condiments spice-mix salts peppers herbs", "pantry džem/marmeláda": "jams fruit-jams marmalades fruit-preserves", "pantry med": "honeys",
  "pantry pomazánka na sladko": "chocolate-spreads hazelnut-spreads cocoa-and-hazelnuts-spreads", "pantry ořechové máslo": "peanut-butters nut-butters",
  "pantry müsli/cereálie": "breakfast-cereals mueslis granolas flakes corn-flakes extruded-cereals", "pantry vločky/kaše": "oat-flakes rolled-oats porridge oatmeal rolled-flakes", "pantry obiloviny/semínka": "groats buckwheat couscous bulgur quinoa cereal-grains seeds",
  "pantry na pečení": "baking-mixes baking-powders cooking-helpers dessert-mixes yeasts baking-decorations cocoa-powders", "pantry nakládané": "pickles pickled-vegetables sauerkraut olives fermented-vegetables",
  "pantry protein/doplňky": "protein-powders bodybuilding-supplements dietary-supplements protein-bars", "pantry dětská výživa": "baby-foods baby-milks",
  "snacks čokoláda": "chocolates dark-chocolates milk-chocolates filled-chocolates white-chocolates chocolate-candies bars-covered-with-chocolate cocoa-and-its-products", "snacks sušenky": "biscuits cookies wafers stuffed-wafers biscuits-and-crackers filled-biscuits gingerbreads chocolate-biscuits dry-biscuits",
  "snacks bonbóny": "candies gummi-candies chewing-gum confectioneries lollipops marshmallows hard-candies", "snacks chipsy": "crisps potato-crisps chips-and-fries corn-chips tortilla-chips puffed-salty-snacks", "snacks krekry/tyčinky": "crackers pretzels salty-snacks appetizers breadsticks popcorn puffed-grain-cakes puffed-rice-cakes crackers-appetizers",
  "snacks oříšky": "nuts almonds cashew-nuts peanuts pistachios walnuts hazelnuts roasted-nuts nuts-and-their-products", "snacks tyčinka": "bars cereal-bars fruit-bars sweet-snacks energy-bars chocolate-bars",
  "drinks voda": "waters mineral-waters spring-waters flavored-waters carbonated-waters", "drinks džus": "juices fruit-juices juices-and-nectars fruit-nectars orange-juices apple-juices smoothies", "drinks limonáda": "sodas carbonated-drinks sweetened-beverages colas lemonades artificially-sweetened-beverages non-alcoholic-beverages iced-teas beverages",
  "drinks energetický nápoj": "energy-drinks", "drinks sirup": "syrups flavoured-syrups", "drinks káva": "coffees ground-coffees instant-coffees coffee-capsules coffee-drinks coffee-beans roasted-coffees", "drinks čaj": "teas green-teas black-teas herbal-teas tea-bags", "drinks kakao": "instant-beverages cocoa-and-chocolate-powders hot-chocolates",
  "drinks pivo": "beers lagers non-alcoholic-beers", "drinks víno": "wines white-wines red-wines sparkling-wines", "drinks alkohol": "alcoholic-beverages spirits hard-liquors liqueurs vodka rums", "drinks rostlinný nápoj": "plant-based-milk-alternatives oat-based-drinks soy-based-drinks almond-based-drinks milk-substitutes",
  "other mražené": "frozen-foods frozen-vegetables frozen-desserts frozen-fishes frozen-ready-made-meals", "other zmrzlina": "ice-creams ice-creams-and-sorbets ice-cream-tubs", "other pizza": "pizzas", "other hotové jídlo": "meals prepared-meals ready-made-meals sandwiches microwave-meals prepared-salads stews",
}).flatMap(([head, tags]) => { const [category, ...words] = head.split(" "); return tags.split(" ").map((tag) => [`en:${tag}`, { category, words: words.join(" ") }]); });
const typeOf = new Map(types);
/** Výrobky bez štítku zařadíme podle názvu. Pořadí rozhoduje: "máslové sušenky" jsou sušenky a "čokoládové mléko" mléko. */
const byName = [
  [/zmrzlin|nanuk|mrazeny krem/, "ice-creams"], [/pizz/, "pizzas"], [/mrazen|hlubokozmraz|hranolk/, "frozen-foods"],
  [/tycink|tycka|\bbar\b/, "bars"], [/protein|whey|kreatin|\bgel\b/, "protein-powders"], [/susenk|oplatk|tatrank|trubick|piskot|esicka|cookie|vafl/, "biscuits"],
  [/brambur|chips|krupk/, "crisps"], [/krekr|tycky|preclik|popcorn|krehke|chlebick|crispbread/, "crackers"], [/bonbon|zvyk|lizatk|pendrek|marshmallow|zele/, "candies"],
  [/(sojov|ovesn|mandlov|ryzov|kokosov)\S* (napoj|mlek)/, "plant-based-milk-alternatives"], [/tofu|tempeh|vegan|rostlinn/, "tofu"],
  [/jogurt|skyr/, "yogurts"], [/kefir|acidof|probio/, "kefir"], [/tvaroh/, "quarks"], [/pudink|dezert|smakoun/, "dairy-desserts"], [/smetan(a|ka)\b/, "creams"],
  [/arasidov\S* (maslo|krem)/, "peanut-butters"], [/polevk|bujon|vyvar/, "soups"], [/kecup/, "ketchup"], [/horcic/, "mustards"], [/majonez|dresink|tatarsk\S* omack/, "mayonnaises"], [/pomazank|hummus|pastik/, "salted-spreads"],
  [/omack|pesto|sugo/, "sauces"], [/dzem|marmelad|povidl/, "jams"], [/\bmed\b/, "honeys"], [/cokolad|pralin/, "chocolates"], [/\bmasl[oa]\b/, "butters"],
  [/\bsyr(y|u|ek|ky)?\b|eidam|gouda|hermelin|mozzarel|ementa|cedar|parmaz|\bniva\b|feta/, "cheeses"], [/salam|vysocina|polican|cabajk|lovecky/, "salami"], [/sunk|prosciutt/, "hams"], [/park(y|u)\b|klobas|spekac|parek/, "sausages"], [/slanin/, "bacon"],
  [/kurec|veprov|hovez|krut|kachn|steak|rizk|mlete maso|burger|tatarak/, "meats"], [/losos|tunak|tresk|\bryb|sled|makrel|krevet|sardin/, "fishes"], [/vejc|vajic/, "eggs"], [/mlek/, "milks"],
  [/kasa|kase|vlock|ovsank/, "oat-flakes"], [/musli|granol|cereal|lupink/, "breakfast-cereals"], [/testovin|spaget|penne|fusill|nudl|gnocchi/, "pastas"], [/\bryze/, "rices"], [/mouk[ay]/, "flours"], [/cukr\b/, "sugars"],
  [/\bolej/, "vegetable-oils"], [/\bocet/, "vinegars"], [/cocka|fazol|cizrn|hrach/, "legumes"], [/koreni|\bsul\b|pepr\b|kmin|paprika mlet/, "spices"], [/jahl|kuskus|bulgur|quino|pohank|semin/, "groats"],
  [/koktejl|energy|energet/, "energy-drinks"], [/\bpivo|lezak|radler|birell/, "beers"], [/\bvino\b|sekt\b|prosecc/, "wines"], [/\bcaj/, "teas"], [/\bkava|kave|caff|coffee|espress/, "coffees"], [/sirup/, "syrups"],
  [/dzus|smoothie|\bstava|nektar/, "juices"], [/mineral|\bvoda|perliv/, "waters"], [/limonad|\bcola\b|tonic|kofola/, "sodas"], [/orech|orisk|mandl|kesu|pistac|arasid/, "nuts"],
  [/chleb|rohlik|housk|baget|toast|tortil/, "breads"], [/kolac|buchta|dort|zavin|koblih|croissant|babovk|muffin/, "cakes"], [/okurk|olivy|zeli/, "pickles"], [/salat|obed|hotov|knedl|gulas/, "meals"], [/jablk|banan|jahod|malin|boruv|svestk|ovoc|rozink/, "fruits"], [/rajc|zelenin|mrkev|kukuric|hrasek|zampion/, "vegetables"],
];
const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const typeByName = (name) => { const hit = byName.find(([pattern]) => pattern.test(plain(name))); return hit ? typeOf.get(`en:${hit[1]}`) : null; };
const allergens = {
  "en:gluten": "gluten", "en:crustaceans": "crustaceans", "en:eggs": "eggs", "en:fish": "fish", "en:peanuts": "peanuts", "en:soybeans": "soy", "en:milk": "milk", "en:nuts": "nuts",
  "en:celery": "celery", "en:mustard": "mustard", "en:sesame-seeds": "sesame", "en:sulphur-dioxide-and-sulphites": "sulphites", "en:lupin": "lupin", "en:molluscs": "molluscs",
};
const allergenIds = Object.values(allergens);
/** Alergeny jako čísla, kvůli velikosti. null = v databázi chybí. */
const pack = (tags) => [...new Set((tags ?? []).flatMap((t) => (allergens[t] ? [allergenIds.indexOf(allergens[t])] : [])))];

const clean = (text, max) => {
  let s = String(text ?? "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/&quot;/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  // Název celý velkými písmeny přepíšeme na běžný zápis.
  if (s.length > 4 && s === s.toUpperCase() && /\p{L}{4}/u.test(s)) s = s[0] + s.slice(1).toLowerCase();
  return (s[0]?.toUpperCase() ?? "") + s.slice(1, max);
};
/** Hodnoty na 100 g nebo ml: název v databázi, nejvyšší uvěřitelná hodnota, počet desetinných míst. Pořadí čte src/lib/facts.ts. */
const nutrients = [["energy-kcal", 905, 0], ["proteins", 100, 1], ["carbohydrates", 100, 1], ["sugars", 100, 1], ["fat", 100, 1], ["saturated-fat", 100, 1], ["fiber", 100, 1], ["salt", 100, 2]];
const packs = [[/plastic|:pet\b|\bpp\b|\bpe\b|polystyrene|polypropylene|plast/, 1], [/glass|\bsklo|sklenic/, 2], [/paper|cardboard|carton|papir/, 4], [/metal|alumin|\bcan\b|steel|tin\b/, 8]];
/** Živiny, stupeň zpracování NOVA, počet přídatných látek, bio a materiály obalu. null = databáze nic z toho neví. */
function factsOf(r) {
  const values = nutrients.map(([name, max, digits]) => {
    const per = r.nutrition?.find((n) => n.name === name)?.per;
    return typeof per === "number" && per >= 0 && per <= max ? Number(per.toFixed(digits)) : null;
  });
  const nova = [1, 2, 3, 4].includes(r.nova_group) ? r.nova_group : null;
  // Bez přečteného složení je nula přídatných látek jen prázdný údaj.
  const additives = r.ingredients_n > 0 && Number.isInteger(r.additives_n) ? r.additives_n : null;
  const tags = (r.packaging_tags ?? []).join(" ");
  const all = [...values, nova, additives, r.organic === true ? 1 : 0, packs.reduce((sum, [pattern, bit]) => sum + (pattern.test(tags) ? bit : 0), 0)];
  return all.some((v) => v) || additives === 0 ? all : null;
}
const czechShops = /albert|billa|tesco|lidl|kaufland|penny|globus|coop|makro|\bdm\b|rossmann|teta|rohlik|kosik|hruska|zabka|norma/i;

const rows = readFileSync("katalog-food.json", "utf8").trim().split("\n").map((line) => JSON.parse(line));
const bare = (code) => String(code).replace(/^0+/, "");
const known = new Map(readFileSync("katalog-ceny.json", "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)).map((p) => [bare(p.code), p]));
const unknownTags = new Map();
const seen = new Set();
const out = [];
for (const r of rows) {
  const named = new Map((r.product_name ?? []).map((n) => [n.lang, n.text]));
  const local = named.get("cs") || named.get("sk");
  const name = clean(local || named.get("main") || named.get("en"), 80);
  const scans = r.unique_scans_n ?? 0;
  const ours = /^85[89]/.test(r.code);
  // Bez českého názvu bereme jen to, co lidé opravdu skenují.
  if (!/^\d{8,14}$/.test(r.code) || name.length < 3 || !/\p{L}{2}/u.test(name) || (!local && !ours && scans < 3 && !known.has(bare(r.code)))) continue;
  const brand = clean((r.brands ?? "").split(",")[0], 40) || null;
  const quantity = clean(r.quantity, 24).toLowerCase().replace(/(\d)\s*(kg|g|gr|ml|cl|dl|l|ks)\b\.?/g, (_, n, u) => `${n} ${u === "gr" ? "g" : u}`).replace(/(\d)\.(\d)/g, "$1,$2") || null;
  const key = plain(`${name}|${brand}|${quantity}`);
  if (seen.has(key)) continue;
  seen.add(key);
  const tags = r.categories_tags ?? [];
  const type = tags.map((t) => typeOf.get(t)).filter(Boolean).at(-1) ?? typeByName(name) ?? null;
  if (!type) for (const t of tags.slice(-2)) unknownTags.set(t, (unknownTags.get(t) ?? 0) + 1);
  const front = ["front_cs", "front_sk", `front_${r.lang}`, "front_en"].map((k) => (r.images ?? []).find((i) => i.key === k)).find(Boolean) ?? r.images?.[0];
  const score = Math.round((Math.log2(1 + scans) * 2 + (local ? 6 : 0) + (ours ? 4 : 0) + (front ? 4 : -4) + (tags.length ? 2 : 0) + ((r.stores_tags ?? []).some((s) => czechShops.test(s)) ? 3 : 0) + (quantity ? 1 : 0) + (known.has(bare(r.code)) ? 2 : 0)) * 10) / 10;
  const grade = "abcde".includes(r.nutriscore_grade ?? "x") ? r.nutriscore_grade : null;
  out.push({ score, type, row: [r.code, name, brand, quantity, front?.rev ? `${front.key.slice(6)}.${front.rev}` : null, type, r.allergens_tags?.length ? pack(r.allergens_tags) : null, pack(r.traces_tags), grade, factsOf(r)] });
}
out.sort((a, b) => b.score - a.score || a.row[0].localeCompare(b.row[0]));
const kinds = [...new Map(out.flatMap((o) => (o.type ? [[`${o.type.category} ${o.type.words}`, o.type]] : []))).values()];
const kindIndex = new Map(kinds.map((k, i) => [`${k.category} ${k.words}`, i]));
for (const o of out) o.row[5] = o.type ? kindIndex.get(`${o.type.category} ${o.type.words}`) : null;

const prices = Object.fromEntries(out.flatMap(({ row: [code] }) => {
  const p = known.get(bare(code));
  return p ? [[code, [Number(p.price), p.date, clean(p.store, 40) || null, p.per_kg === true, p.discounted === true]]] : [];
}));

// Neúplný export nesmí přepsat dobrý katalog.
const before = existsSync("data/katalog.json") ? JSON.parse(readFileSync("data/katalog.json", "utf8")).products.length : 0;
if (out.length < Math.max(3000, before * 0.7)) throw new Error(`Podezřele málo výrobků: ${out.length}, dřív ${before}`);
const head = JSON.stringify({ date: new Date().toISOString().slice(0, 10), allergens: allergenIds, kinds: kinds.map((k) => [k.category, k.words]), prices });
writeFileSync("data/katalog.json", `${head.slice(0, -1)},"products":[\n${out.map((o) => JSON.stringify(o.row)).join(",\n")}\n]}\n`);
console.log(`S cenou ${Object.keys(prices).length} z ${known.size}`);
const withFacts = (i) => out.filter((o) => o.row[9]?.[i] != null).length;
console.log(`Živiny ${withFacts(0)}, bílkoviny ${withFacts(1)}, NOVA ${withFacts(8)}, přídatné látky ${withFacts(9)}`);
console.log(`Výrobků ${out.length} z ${rows.length}, bez druhu ${out.filter((o) => !o.type).length}, bez fotky ${out.filter((o) => !o.row[4]).length}`);
console.log("Neznámé štítky:", [...unknownTags].sort((a, b) => b[1] - a[1]).slice(0, 90).map(([t, n]) => `${t} ${n}`).join(", "));
