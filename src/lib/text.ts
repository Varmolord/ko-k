/** Porovnání textu bez ohledu na diakritiku, velikost písmen a mezery navíc. */
export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
}
