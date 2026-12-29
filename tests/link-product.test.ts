import { describe, expect, it } from "vitest";
import { fillFromShot, itemFromLink, nameFromUrl } from "@/lib/link-product";
import { compareItemSchema } from "@/lib/schemas";

const ALZA = "https://www.alza.cz/siguro-vt-h311b-turbovac-light-bldc-compact-d12830052.htm";
const name = (url: string) => nameFromUrl(new URL(url));
const shot = { name: "Siguro VT-H311B", brand: "Siguro", price: 2999, currency: "CZK", stars: 4.6, ratingCount: 120, warrantyMonths: 24, parameters: [{ name: "Výdrž baterie", value: "45 dní" }] };

describe("produkt z odkazu, který obchod nenechá načíst", () => {
  it("vyčte název z adresy a čísla zboží vynechá", () => {
    expect(name(ALZA)).toBe("Siguro VT H311B Turbovac Light BLDC Compact");
    expect(name("https://www.datart.cz/p/12345678/bezdratova-sluchatka-sony.html?x=1")).toBe("Bezdratova Sluchatka Sony");
    expect(name("https://obchod.cz/kaf%C3%A9-lavazza-1000g/")).toBe("Kafé Lavazza 1000G");
    expect(name("https://obchod.cz/%E0%A4%A")).toBe("");
    expect(name("https://obchod.cz/produkt/123456")).toBe("");
  });
  it("připraví obchod a odkaz, cenu si nevymyslí", () => {
    const item = itemFromLink(` ${ALZA} `, "manual-1", "2026-12-29T10:00:00.000Z")!;
    expect(item).toMatchObject({ store: "alza", url: ALZA, price: null, source: "manual" });
    expect(compareItemSchema.safeParse(item).success).toBe(true);
    expect(itemFromLink("vysavač", "k", "2026-12-29T10:00:00.000Z")).toBeNull();
  });
  it("údaje ze snímku doplní a cizí měnu nebere jako koruny", () => {
    const item = itemFromLink(ALZA, "manual-1", "2026-12-29T10:00:00.000Z")!;
    const filled = fillFromShot(item, shot);
    expect(filled).toMatchObject({ name: "Siguro VT-H311B", price: 2999, quality: 92, warranty: 24, durability: { value: 45, unit: "days" }, store: "alza", url: ALZA });
    expect(filled.manual).toEqual(["price", "quality", "durability", "warranty"]);
    expect(compareItemSchema.safeParse(filled).success).toBe(true);
    expect(fillFromShot(item, { ...shot, currency: "EUR" })).toMatchObject({ price: null, foreignCurrency: "EUR" });
  });
});
