import { describe, expect, it } from "vitest";
import { cardProblem, eanValid, guessCodeType, isPaymentCard } from "@/lib/cards";
import { cleanDraft, parseSimple, type AiCoupon } from "@/lib/coupon-draft";
import { parseFeed } from "@/lib/coupon-providers/feed";
import { bestDeal, dealsByStore, discounted, hostLabel, sameStore, type WalletCoupon } from "@/lib/deals";
import { reminderIcs } from "@/lib/ics";
import type { WalletItem } from "@/lib/schemas";
import { createWalletCrypto } from "@/lib/wallet-crypto";

const today = "2026-12-29";
const coupon = (over: Partial<WalletCoupon> = {}): WalletCoupon => ({
  kind: "coupon", id: "11111111-1111-4111-8111-111111111111", store: "Planeo", discount: { type: "percent", value: 20 }, code: "ABC", codeType: null,
  validUntil: "2027-01-10", minPurchase: null, conditions: null, category: null, url: null, used: false, ...over,
});

describe("karty", () => {
  it("odmítne platební karty, i s mezerami", () => {
    for (const n of ["4111 1111 1111 1111", "5555555555554444", "2223003122003222", "378282246310005", "6011111111111117"]) expect(isPaymentCard(n), n).toBe(true);
    for (const n of ["4111111111111112", "2000000000008", "6340041234567890123", "1234567890"]) expect(isPaymentCard(n), n).toBe(false);
  });
  it("odmítne doklady a bankovní údaje, i podle názvu", () => {
    const by = (name: string, codeValue: string) => cardProblem({ name, codeType: "qrcode", codeValue });
    expect(by("Obchod", "IDCZE1234567890<<<<<<<<<<<<<<<")).toBe("document");
    expect(by("Obchod", "900101/1234")).toBe("document");
    expect(by("Obchod", "CZ6508000000192000145399")).toBe("document");
    expect(by("Obchod", "SPD*1.0*ACC:CZ65")).toBe("document");
    expect(by("Občanský průkaz", "123")).toBe("document");
    expect(by("Moje Visa", "123")).toBe("payment");
    for (const shop of ["COOP", "Albert", "Lidl Plus", "Pasáž", "dm drogerie"]) expect(by(shop, "123"), shop).toBeNull();
  });
  it("ověří kontrolní číslici a odhadne typ", () => {
    expect(eanValid("2000000000008")).toBe(true);
    expect(cardProblem({ name: "A", codeType: "ean13", codeValue: "2000000000009" })).toBe("checksum");
    expect([guessCodeType("2000000000008"), guessCodeType("96385074"), guessCodeType("12345")]).toEqual(["ean13", "ean8", "code128"]);
  });
});

describe("šifrování peněženky", () => {
  const crypto = createWalletCrypto("x".repeat(40))!;
  const item: WalletItem = coupon();
  it("vrátí stejná data a v textu nic neprozradí", () => {
    const sealed = crypto.seal("anna", item);
    expect(crypto.open("anna", item.id, sealed)).toEqual(item);
    expect(sealed).not.toContain("Planeo");
    expect(crypto.seal("anna", item)).not.toBe(sealed);
  });
  it("cizí účet, jiná položka, jiný klíč ani upravený text neprojdou", () => {
    const sealed = crypto.seal("anna", item);
    expect(() => crypto.open("bob", item.id, sealed)).toThrow();
    expect(() => crypto.open("anna", "22222222-2222-4222-8222-222222222222", sealed)).toThrow();
    expect(() => createWalletCrypto("y".repeat(40))!.open("anna", item.id, sealed)).toThrow();
    expect(() => crypto.open("anna", item.id, sealed.slice(0, -3) + "AAA")).toThrow();
  });
  it("bez dostatečně dlouhého klíče se nezapne", () => {
    expect(createWalletCrypto(undefined)).toBeNull();
    expect(createWalletCrypto("krátký")).toBeNull();
  });
});

describe("slevy v cenách", () => {
  const product = { price: 1000, store: "planeo" };
  it("počítá procenta i koruny a nejde pod nulu", () => {
    expect(discounted(99.9, { type: "percent", value: 15 })).toBe(84.92);
    expect(discounted(100, { type: "amount", value: 300 })).toBe(0);
    expect(discounted(100, { type: "other", text: "1+1 zdarma" })).toBeNull();
  });
  it("započítá jen platnou slevu stejného obchodu", () => {
    expect(bestDeal(product, [coupon()], today)).toMatchObject({ price: 800, state: "applied" });
    expect(bestDeal(product, [coupon({ validUntil: "2026-12-28" })], today)).toBeNull();
    expect(bestDeal(product, [coupon({ validUntil: today })], today)?.state).toBe("applied");
    expect(bestDeal(product, [coupon({ used: true })], today)).toBeNull();
    expect(bestDeal(product, [coupon({ store: "Datart" })], today)).toBeNull();
    expect(bestDeal({ price: null, store: "planeo" }, [coupon()], today)).toBeNull();
    expect(bestDeal({ price: 1000, store: null }, [coupon()], today)).toBeNull();
  });
  it("hlídá minimální nákup včetně hranice", () => {
    expect(bestDeal(product, [coupon({ minPurchase: 1000 })], today)?.state).toBe("applied");
    expect(bestDeal(product, [coupon({ minPurchase: 1001 })], today)?.state).toBe("min");
  });
  it("neověřitelnou podmínku nezapočítá, jen ukáže", () => {
    expect(bestDeal(product, [coupon({ conditions: "jen pro nové zákazníky" })], today)?.state).toBe("check");
    expect(bestDeal(product, [coupon({ category: "dairy" })], today)?.state).toBe("check");
  });
  it("slevy nesčítá, vybere nejlepší platnou", () => {
    const many = [coupon({ discount: { type: "amount", value: 100 } }), coupon(), coupon({ discount: { type: "percent", value: 90 }, conditions: "x" })];
    expect(bestDeal(product, many, today)).toMatchObject({ price: 800, state: "applied" });
  });
  it("obchod pozná podle názvu nebo domény, podobný název nestačí", () => {
    expect([hostLabel("www.planeo.cz"), hostLabel("shop.example.co.uk")]).toEqual(["planeo", "example"]);
    expect(sameStore("Planeo", "www.planeo.cz")).toBe(true);
    expect(sameStore("DM", "dm")).toBe(true);
    expect(sameStore("Alza", "alzashop")).toBe(false);
    expect(sameStore("", "")).toBe(false);
  });
  it("k pokladně dá první obchody ze seznamu", () => {
    const card: WalletItem = { kind: "card", id: "33333333-3333-4333-8333-333333333333", name: "Albert", codeType: "ean13", codeValue: "2000000000008", color: "#8a1550", image: null };
    const groups = dealsByStore([coupon(), coupon({ used: true, store: "dm" }), card], ["Albert"], today);
    expect(groups.map((g) => g.store)).toEqual(["Albert", "Planeo"]);
  });
});

describe("čtení kupónu", () => {
  const ai = (over: Partial<AiCoupon> = {}): AiCoupon => ({
    store: "Albert", discountType: "percent", discountValue: 20, discountText: null, code: "ZIMA20", validUntil: "2027-01-05", yearPrinted: true,
    minPurchase: null, conditions: null, category: null, unsure: [], ...over,
  });
  it("jistý text převezme beze změny", () => {
    expect(cleanDraft(ai(), today, { text: "Albert: kód ZIMA20, 20 % do 5. 1. 2027" })).toMatchObject({ code: "ZIMA20", validUntil: "2027-01-05", unsure: [] });
  });
  it("kód, který v textu není, zahodí", () => {
    expect(cleanDraft(ai({ code: "VYMYSL" }), today, { text: "Albert 20 %" })).toMatchObject({ code: null, unsure: ["code"] });
  });
  it("kód z fotky a domyšlený rok nechá ověřit", () => {
    expect(cleanDraft(ai({ yearPrinted: false }), today, {}).unsure.sort()).toEqual(["code", "validUntil"]);
  });
  it("čárový kód má přednost před opsaným", () => {
    const barcode = { value: "2000000000008", type: "ean13" as const };
    expect(cleanDraft(ai({ code: null }), today, { barcode })).toMatchObject({ code: "2000000000008", codeType: "ean13", unsure: [] });
    expect(cleanDraft(ai(), today, { barcode }).unsure).toEqual(["code"]);
  });
  it("nesmyslné hodnoty nepustí dál", () => {
    const draft = cleanDraft(ai({ discountValue: 250, validUntil: "2027-02-31", minPurchase: -5, store: " " }), today, {});
    expect(draft).toMatchObject({ discount: null, validUntil: null, minPurchase: null, store: null });
    expect(draft.unsure).toEqual(expect.arrayContaining(["discount", "validUntil", "store"]));
    expect(cleanDraft(ai({ validUntil: "2026-12-01" }), today, {}).unsure).toContain("validUntil");
  });
  it("samotný kód a odkaz přečte bez AI", () => {
    expect(parseSimple(" ZIMA-20 ")).toMatchObject({ code: "ZIMA-20", store: null });
    expect(parseSimple("https://www.planeo.cz/akce?kod=X10")).toMatchObject({ store: "Planeo", code: "X10", unsure: ["store"] });
    expect(parseSimple("Sleva 20 % s kódem ZIMA")).toBeNull();
  });
});

describe("feed kupónů", () => {
  const row = { id: "1", store: "Obchod", discount: { type: "percent", value: 10 } };
  it("chybějící údaje nechá neuvedené a odkaz označí jako partnerský", () => {
    expect(parseFeed({ coupons: [row] })[0]).toMatchObject({ code: null, validUntil: null, verifiedAt: null, affiliate: true, worked: 0 });
  });
  it("vadné řádky a nebezpečné odkazy přeskočí", () => {
    expect(parseFeed({ coupons: [{ ...row, url: "javascript:alert(1)" }, { ...row, discount: { type: "percent", value: 900 } }, row] })).toHaveLength(1);
    expect(parseFeed("nic")).toEqual([]);
  });
});

it("připomínka je 3 dny předem v 9:00 a neobsahuje řídicí znaky z názvu", () => {
  const ics = reminderIcs("a", "2027-01-05", "Sleva\r\nATTACH:x; dm", new Date("2026-12-29T10:00:00Z"));
  expect(ics).toContain("DTSTART;VALUE=DATE:20270105\r\n");
  expect(ics).toContain("TRIGGER:-P2DT15H");
  expect(ics).toContain("SUMMARY:Sleva\\nATTACH:x\\; dm");
});
