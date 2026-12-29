import { describe, expect, it } from "vitest";
import { compareStores, lastPrices, pricesByStore } from "@/lib/basket";
import type { WalletCard } from "@/lib/deals";
import { isMembership, sharedKeySchema, sharedRef } from "@/lib/list-api";
import type { Purchase, PurchasedItem } from "@/lib/schemas";
import { cardsForStore, searchStores, storeOfCard } from "@/lib/stores";

const card = (name: string): WalletCard => ({ kind: "card", id: crypto.randomUUID(), name, codeType: "ean13", codeValue: "1", color: "#8a1550", image: null });
const names = (cards: string[], store: string) => cardsForStore(cards.map(card), store).map((c) => c.name);
const today = "2026-12-29";
const bought = (store: string | null, date: string, prices: Record<string, number>): Purchase => ({
  id: crypto.randomUUID(), date, list: null, store, total: null,
  items: Object.entries(prices).map(([name, price]): PurchasedItem => ({ name, category: "other", quantity: 1, uses: [], price, bought: true })),
});
const want = (name: string, quantity = 1, over = {}) => ({ name, quantity, uses: [], done: false, ...over });

describe("karta k obchodu", () => {
  it("najde ji i s jiným názvem, přesná shoda má přednost", () => {
    expect(names(["Tesco Clubcard", "Billa"], "Tesco")).toEqual(["Tesco Clubcard"]);
    expect(names(["Albert"], "Albert Hypermarket")).toEqual(["Albert"]);
    expect(names(["dm active beauty"], "dm")).toEqual(["dm active beauty"]);
    expect(names(["Billa Bonus", "BILLA"], "billa")).toEqual(["BILLA"]);
  });
  it("obchod pozná z názvu karty", () => {
    expect(["Billa Bonus", "Tesco Clubcard", "dm active beauty", "Knihy Dobrovský"].map(storeOfCard)).toEqual(["Billa", "Tesco", "dm", "Knihy Dobrovský"]);
  });
  it("cizí kartu nepodstrčí", () => {
    expect(names(["Lidl Plus", "Albert"], "Billa")).toEqual([]);
    expect(names(["Alberta Shop"], "Albert")).toEqual([]);
    expect(names(["", "Billa"], "")).toEqual([]);
  });
  it("hledání nehledí na háčky a napřed dá, co tak začíná", () => {
    expect(searchStores(["COOP Žabka", "Žabka", "Billa"], "zab")).toEqual(["Žabka", "COOP Žabka"]);
  });
});

describe("kde to vyjde nejlevněji", () => {
  const purchases = [
    bought("Billa", "2026-12-20", { Máslo: 60, Mléko: 25, Káva: 200 }),
    bought("Albert", "2026-12-10", { máslo: 50, Mléko: 27 }),
    bought("albert", "2026-11-01", { Máslo: 10 }),
    bought("Lidl", "2026-01-01", { Máslo: 1, Mléko: 1 }),
    bought(null, "2026-12-28", { Máslo: 2 }),
  ];
  const prices = pricesByStore(purchases, today);
  it("bere poslední cenu z každého obchodu, starou a bez obchodu vynechá", () => {
    expect(prices.get("maslo")).toEqual([{ store: "Albert", price: 50, date: "2026-12-10" }, { store: "Billa", price: 60, date: "2026-12-20" }]);
  });
  it("sčítá jen věci známé ve všech porovnaných obchodech", () => {
    expect(compareStores([want("Máslo", 2), want("Mléko"), want("Káva"), want("Sůl")], prices)).toEqual({
      stores: [{ store: "Albert", sum: 127 }, { store: "Billa", sum: 145 }], compared: 2, total: 4, oldest: "2026-12-10",
    });
  });
  it("bez dostatku společných cen nic netvrdí", () => {
    expect(compareStores([want("Máslo"), want("Káva"), want("Sůl")], prices)).toBeNull();
    expect(compareStores([want("Káva")], prices)).toBeNull();
    expect(compareStores([want("Máslo", 1, { done: true }), want("Mléko", 1, { done: true })], prices)).toBeNull();
    expect(compareStores([want("Máslo")], prices)?.compared).toBe(1);
  });
  it("cena z jiného obchodu se do historie nezapíše", () => {
    expect(lastPrices(purchases, "Albert").get("kava")).toBe(200);
    expect(lastPrices(purchases, "Albert", true).get("kava")).toBeUndefined();
    expect(lastPrices(purchases, "Albert").get("maslo")).toBe(50);
  });
});

it("sdílený klíč pozná odkaz od členství", () => {
  const [token, id] = ["A".repeat(43), "11111111-1111-4111-8111-111111111111"];
  expect([sharedRef(token), sharedRef(id)]).toEqual([{ token }, { member: id }]);
  expect([isMembership(token), isMembership(id)]).toEqual([false, true]);
  expect(sharedKeySchema.safeParse("x").success).toBe(false);
});
