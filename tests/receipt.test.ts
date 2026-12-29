import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { boughtFromList, chainOf, cleanReceipt, receiptGap, samePurchase, shareableBranch, unitPrice, type AiReceipt } from "@/lib/receipt";
import type { Purchase } from "@/lib/schemas";
import { chains } from "@/lib/stores";

vi.mock("server-only", () => ({}));
const { catalog } = await import("@/lib/catalog");
const { believable } = await import("@/lib/shared-prices");

const item = (over: Partial<AiReceipt["items"][number]> = {}) => ({ text: "JOG JAH 150G", name: "jogurt jahodový 150 g", quantity: 2, weighed: false, price: 39.8, discounted: false, ...over });
const receipt = (over: Partial<AiReceipt> = {}): AiReceipt => ({ isReceipt: true, store: "ALBERT Česká republika, s.r.o.", branch: "Radlická 1, Praha", date: "2026-12-29", total: 39.8, items: [item()], ...over });

describe("účtenka", () => {
  it("sjednotí obchod, spočítá cenu za kus a nechá text z účtenky", () => {
    const r = cleanReceipt(receipt(), "2026-12-29")!;
    expect(r).toMatchObject({ store: "Albert", date: "2026-12-29", total: 39.8 });
    expect(r.lines[0]).toMatchObject({ text: "JOG JAH 150G", name: "Jogurt jahodový 150 g", quantity: 2 });
    expect(unitPrice(r.lines[0]!)).toBe(19.9);
  });
  it("nesmyslné údaje zahodí a nic si nevymyslí", () => {
    const r = cleanReceipt(receipt({ date: "2027-05-01", total: -5, items: [item({ price: -10 }), item({ price: 0 }), item({ quantity: 0.5 }), item({ weighed: true, quantity: 3 })] }), "2026-12-29")!;
    expect(r).toMatchObject({ date: null, total: null });
    expect(r.lines.map((l) => l.quantity)).toEqual([1, 1]);
    expect(cleanReceipt(receipt({ date: "29.12." }), "2026-12-29")!.date).toBeNull();
    expect(cleanReceipt(receipt({ isReceipt: false }), "2026-12-29")).toBeNull();
    expect(cleanReceipt(receipt({ items: [] }), "2026-12-29")).toBeNull();
  });
  it("pozná řetězec i v názvu firmy, cizí obchod nechá být", () => {
    expect(chainOf("Kaufland Česká republika v.o.s.")).toBe("Kaufland");
    expect(chainOf("BILLA, spol. s r. o.")).toBe("Billa");
    expect(chainOf("dm drogerie markt")).toBe("dm");
    expect(chainOf("Potraviny Novák")).toBeNull();
    expect(cleanReceipt(receipt({ store: "Potraviny Novák" }), "2026-12-29")!.store).toBe("Potraviny Novák");
  });
  it("upozorní, když součet nesedí, zaokrouhlení nevadí", () => {
    expect(receiptGap([{ price: 10.4 }], 10)).toBe(0);
    expect(receiptGap([{ price: 10 }, { price: 5 }], 40)).toBe(25);
    expect(receiptGap([{ price: 50 }], 40)).toBe(-10);
    expect(receiptGap([{ price: 50 }], null)).toBe(0);
  });
  it("sdílí jen pobočku, která vypadá jako adresa", () => {
    expect(shareableBranch("Radlická 117/14, Praha 5")).toBe("Radlická 117/14, Praha 5");
    for (const bad of ["www.levne.cz", "http://x", "<b>", "a@b.cz", "x", "", null]) expect(shareableBranch(bad), String(bad)).toBeNull();
  });
  it("najde stejný nákup v historii a koupené věci na seznamu", () => {
    const p = (over: Partial<Purchase>) => ({ id: "x", date: "2026-12-29", list: null, store: "Albert", total: null, items: [], ...over }) as Purchase;
    expect(samePurchase([p({})], "2026-12-29", "albert")).not.toBeNull();
    expect(samePurchase([p({ store: null })], "2026-12-29", "Lidl")).not.toBeNull();
    expect(samePurchase([p({})], "2026-12-29", "Lidl")).toBeNull();
    expect(samePurchase([p({})], "2026-12-28", "Albert")).toBeNull();
    const list = ["Mléko", "Sýr", "Jablka", "Mouka hladká"].map((name) => ({ name }));
    expect(boughtFromList(list, ["Mléko polotučné, Madeta", "Syrovátka", "Jablko Gala", "Mouka polohrubá"]).map((i) => i.name)).toEqual(["Mléko", "Jablka"]);
  });
});

describe("výrobek k řádku z účtenky", () => {
  const find = (name: string, store: string | null = null) => catalog()!.forReceipt(name, store);
  it("navrhne správné výrobky a nejasné nepředvybere", () => {
    const kofola = find("Kofola original 2 l");
    expect(kofola).toMatchObject({ sure: true, products: [{ brand: "Kofola", quantity: "2 l" }, {}, {}, {}] });
    expect(find("Tatranky čokoládové 47 g").products[0]?.name).toMatch(/Tatranky/);
    expect(find("Mléko polotučné 1 l").sure).toBe(false);
    expect(find("Jogurt jahodový 150 g").products.every((p) => /jogurt|jahod/i.test(p.name))).toBe(true);
  });
  it("co v katalogu není, nenavrhne", () => {
    expect(find("Toaletní papír Harmony")).toEqual({ products: [], sure: false });
    expect(find("123 456")).toEqual({ products: [], sure: false });
  });
});

describe("sdílené ceny", () => {
  const shared = { code: "1", price: 20, store: "Albert", branch: null, date: "2026-12-29", discounted: false, reports: 1 };
  const known = (price: number) => ({ price, date: "2026-12-01", store: "Lidl", perKg: false, discounted: false });
  it("jediné hlášení mimo známou cenu neukáže, potvrzené ano", () => {
    expect(believable(shared, known(19))).toBe(true);
    expect(believable({ ...shared, price: 190 }, known(19))).toBe(false);
    expect(believable({ ...shared, price: 2 }, known(19))).toBe(false);
    expect(believable({ ...shared, price: 190, reports: 2 }, known(19))).toBe(true);
    expect(believable({ ...shared, price: 190 }, null)).toBe(true);
  });
  it("databáze zná stejné obchody jako aplikace", () => {
    const file = readdirSync("supabase/migrations").find((f) => f.endsWith("_shared_prices.sql"))!;
    const list = /store in \(([^)]+)\)/.exec(readFileSync(`supabase/migrations/${file}`, "utf8"))![1]!;
    expect(list.split(", ").map((s) => s.slice(1, -1))).toEqual(chains);
  });
});
