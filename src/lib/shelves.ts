import type { Category } from "./schemas";

/**
 * Regály na úvodu a na stránce Přidat. `kinds` jsou druhy z katalogu, `examples` obrázky na štítku.
 * Alkohol a energetické nápoje sem schválně nepatří, nabízet je sami od sebe nebudeme.
 */
export const shelves = [
  { id: "drinks", department: "drinks", art: "Voda", kinds: ["limonáda", "džus", "voda", "káva", "čaj", "sirup"] },
  { id: "meat", department: "dairy", art: "Šunka", kinds: ["maso", "šunka", "salám", "párky/klobása", "slanina"] },
  { id: "snacks", department: "snacks", art: "Chipsy", kinds: ["chipsy", "oříšky", "krekry/tyčinky", "tyčinka"] },
  { id: "dairy", department: "dairy", art: "Mléko", kinds: ["jogurt", "sýr", "mléko", "máslo", "tvaroh", "kefír"] },
  { id: "sweets", department: "snacks", art: "Čokoláda", kinds: ["čokoláda", "sušenky", "bonbóny"] },
  { id: "bakery", department: "bakery", art: "Chléb", kinds: ["chléb/pečivo", "sladké pečivo"] },
  { id: "pantry", department: "pantry", art: "Těstoviny", kinds: ["těstoviny", "rýže", "omáčka", "müsli/cereálie", "olej", "konzerva"] },
  { id: "frozen", department: "other", art: "Zmrzlina", kinds: ["zmrzlina", "pizza", "mražené"] },
] as const satisfies readonly { id: string; department: Category; art: string; kinds: readonly string[] }[];

export type ShelfId = (typeof shelves)[number]["id"];
export const shelfIds = shelves.map((s) => s.id) as [ShelfId, ...ShelfId[]];
