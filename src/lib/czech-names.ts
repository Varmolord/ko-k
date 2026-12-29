import { normalizeText } from "./text";

/**
 * "250 g hladké mouky" patří na seznam jako "hladká mouka". Bez toho by se stejná surovina
 * ze dvou receptů nesloučila. Tabulka je záměrně malá: co nezná, nechá, jak je v receptu.
 */
type Form = "f" | "m" | "n" | "p" | "np";
const nouns: Record<Form, string> = {
  f: "mouka:mouky cibule:cibule,cibuli smetana:smetany mrkev:mrkve,mrkvi sůl:soli strouhanka:strouhanky paprika:papriky čokoláda:cokolady krupice:krupice hořčice:horcice petržel:petrzele petrželka:petrzelky bazalka:bazalky pažitka:pazitky majoránka:majoranky skořice:skorice rýže:ryze čočka:cocky cizrna:cizrny kukuřice:kukurice slanina:slaniny šunka:sunky cuketa:cukety okurka:okurky brokolice:brokolice šlehačka:slehacky niva:nivy voda:vody omáčka:omacky šťáva:stavy kůra:kury pasta:pasty majonéza:majonezy klobása:klobasy želatina:zelatiny soda:sody mozzarella:mozzarelly feta:fety",
  m: "cukr:cukru olej:oleje ocet:octa česnek:cesneku pepř:pepre kmín:kminu kopr:kopru sýr:syra parmazán:parmazanu parmezán:parmezanu eidam:eidamu jogurt:jogurtu tvaroh:tvarohu med:medu kečup:kecupu vývar:vyvaru bujón:bujonu škrob:skrobu prášek:prasku rum:rumu hrášek:hrasku špenát:spenatu pórek:porku celer:celeru květák:kvetaku zázvor:zazvoru protlak:protlaku tymián:tymianu rozmarýn:rozmarynu losos:lososa chléb:chleba pudink:pudinku,pudingu džem:dzemu hrách:hrachu koriandr:koriandru citron:citronu,citrony lilek:lilku salát:salatu",
  n: "máslo:masla mléko:mleka maso:masa droždí:drozdi kakao:kakaa víno:vina zelí:zeli sádlo:sadla koření:koreni kuře:kurete pivo:piva těsto:testa",
  p: "brambory:brambor papriky:paprik cukety:cuket okurky:okurek houby:hub žampiony:zampionu ořechy:orechu oříšky:orisku mandle:mandli fazole:fazoli těstoviny:testovin vločky:vlocek rozinky:rozinek olivy:oliv jahody:jahod borůvky:boruvek švestky:svestek žloutky:zloutku bílky:bilku špagety:spaget krevety:krevet brusinky:brusinek rohlíky:rohliku párky:parku",
  np: "rajčata:rajcat jablka:jablek vejce:vajec vajíčka:vajicek prsa:prsou stehna:stehen játra:jater",
};
const byForm = new Map(
  (Object.keys(nouns) as Form[]).flatMap((form) =>
    nouns[form].split(" ").flatMap((entry) => {
      const [base, forms] = entry.split(":");
      return forms!.split(",").map((f) => [f, { base: base!, form }] as const);
    }),
  ),
);

const bases = new Set([...byForm.values()].map(({ base }) => normalizeText(base)));

/** Je v textu surovina z tabulky, v jakémkoli tvaru? */
export const hasFoodNoun = (text: string) => normalizeText(text).split(" ").some((w) => byForm.has(w) || bases.has(w));

const endings: Record<Form, [RegExp, string][]> = {
  f: [[/é$/, "á"]],
  m: [[/ého$/, "ý"], [/ího$/, "í"]],
  n: [[/ého$/, "é"], [/ího$/, "í"]],
  p: [[/ých$/, "é"], [/ích$/, "í"]],
  np: [[/ých$/, "á"], [/ích$/, "í"]],
};

export function nominative(name: string): string {
  const list = name.split(" ");
  const at = list.findIndex((w) => byForm.has(normalizeText(w)));
  if (at < 0) return name;
  // Před podstatným jménem smí být jen přídavná jména, jinak jde o vazbu jako "filet z lososa".
  if (!list.slice(0, at).every((w) => w.length > 2 && /(ého|ího|ých|ích|é|í|á|ý|ě|o)$/i.test(w))) return name;
  const { base, form } = byForm.get(normalizeText(list[at]!))!;
  const before = list.slice(0, at).map((w) => {
    const rule = endings[form].find(([pattern]) => pattern.test(w));
    return rule ? w.replace(rule[0], rule[1]) : w;
  });
  return [...before, base, ...list.slice(at + 1)].join(" ");
}
