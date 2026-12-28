/** Čísla v textu, česky "1 290,50" i anglicky "1,290.50". */
export function numbersInText(text: string): number[] {
  return [...text.matchAll(/\d{1,3}(?:[\s\u00a0\u202f]\d{3})+(?:,\d+)?|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?/g)].map(([raw]) => {
    const spaced = raw.replace(/[\s\u00a0\u202f]/g, "");
    return Number(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(spaced) ? spaced.replace(/,/g, "") : spaced.replace(",", "."));
  });
}

/** Čísla, která AI napsala, ale v podkladech nejsou. */
export function unsupportedNumbers(text: string, facts: unknown): number[] {
  const known = new Set<number>();
  JSON.stringify(facts, (_, value: unknown) => {
    if (typeof value === "number") known.add(value);
    if (typeof value === "string") for (const n of numbersInText(value)) known.add(n);
    return value;
  });
  return numbersInText(text).filter((n) => !known.has(n));
}
