/** První webový odkaz v textu. Telefony ho při sdílení posílají různě: v `url`, v `text` i s názvem stránky. */
export function findLink(...parts: (string | null | undefined)[]): string | null {
  for (const part of parts) {
    const found = /https?:\/\/[^\s<>"]+/i.exec(part ?? "")?.[0].replace(/[),.;!?]+$/, "");
    if (found && found.length <= 2000 && URL.canParse(found)) return found;
  }
  return null;
}

/** Odkaz z pole, kam jde psát i název: celá adresa, "www.neco.cz" i "neco.cz/recept". */
export function typedLink(text: string): string | null {
  const plain = text.trim();
  return findLink(plain, /^(www\.\S+|[a-z\d-]+(\.[a-z\d-]+)+\/\S*)$/i.test(plain) ? `https://${plain}` : null);
}

/** Vypadá adresa sama na recept? Rozhoduje jen tam, kde to nepoznáme ze stránky. */
export const looksLikeRecipe = (link: string) => /recept|recipe|vareni|cooking/i.test(link.split(/[?#]/)[0]!);
