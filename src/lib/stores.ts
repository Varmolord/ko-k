import { sameStore, type WalletCard } from "./deals";
import { normalizeText } from "./text";

/** Obchody, které nabízíme k výběru, i když je člověk ještě nikde nemá. */
export const chains = ["Albert", "Billa", "COOP", "Globus", "Kaufland", "Lidl", "Penny", "Tesco", "dm", "Rossmann", "Teta", "Žabka", "Makro", "Hruška"];

const firstWord = (s: string) => normalizeText(s).split(/[^\p{L}\p{N}]+/u).find(Boolean) ?? "";

/** Karta k obchodu. "Tesco Clubcard" patří k Tescu a "Albert" k Albert Hypermarketu, přesná shoda má přednost. */
export function cardsForStore(cards: WalletCard[], store: string): WalletCard[] {
  const exact = cards.filter((c) => sameStore(c.name, store));
  const word = firstWord(store);
  return exact.length ? exact : cards.filter((c) => word.length > 1 && firstWord(c.name) === word);
}

/** Obchod, ke kterému karta patří: "Billa Bonus" je Billa. Neznámý název zůstane, jak je. */
export const storeOfCard = (name: string): string => chains.find((c) => firstWord(c) === firstWord(name)) ?? name;

/** Hledání bez ohledu na velikost písmen a háčky. Napřed co tak začíná. */
export function searchStores(stores: string[], query: string): string[] {
  const text = normalizeText(query);
  const starts = stores.filter((s) => normalizeText(s).startsWith(text));
  return [...starts, ...stores.filter((s) => !starts.includes(s) && normalizeText(s).includes(text))];
}
