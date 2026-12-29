import { describe, expect, it } from "vitest";
import { CARD_BYTES, CARD_RATIO, centered, place, textOn } from "@/lib/card-image";
import { cardColors, walletItemSchema } from "@/lib/schemas";
import { createWalletCrypto } from "@/lib/wallet-crypto";

describe("obrázek karty", () => {
  const [w, h] = [856, 856 / CARD_RATIO];
  it("při základní velikosti kartu vyplní, i otočený", () => {
    for (const rotation of [0, 90, 180, 270]) {
      for (const image of [{ width: 3000, height: 1000 }, { width: 1000, height: 3000 }]) {
        const { scale } = place(image, { ...centered, rotation }, w, h);
        const [iw, ih] = rotation % 180 ? [image.height, image.width] : [image.width, image.height];
        expect(iw * scale).toBeGreaterThanOrEqual(w - 0.01);
        expect(ih * scale).toBeGreaterThanOrEqual(h - 0.01);
      }
    }
  });
  it("posun nepustí obrázek mimo kartu", () => {
    const image = { width: 1712, height: 1712 / CARD_RATIO };
    expect(place(image, { ...centered, x: 9, y: -9 }, w, h)).toMatchObject({ x: 0, y: 0 });
    const zoomed = place(image, { ...centered, zoom: 2, x: 9, y: -9 }, w, h);
    expect([zoomed.x, zoomed.y]).toEqual([w / 2, -h / 2]);
  });
  it("písmo je čitelné na každé barvě", () => {
    expect([textOn("#ffffff"), textOn("#f2b705"), textOn("#111111"), textOn("#8a1550")]).toEqual(["#000000", "#000000", "#ffffff", "#ffffff"]);
    for (const c of cardColors) expect(["#000000", "#ffffff"]).toContain(textOn(c));
  });
  const card = { kind: "card", id: "11111111-1111-4111-8111-111111111111", name: "Lidl", codeType: "ean13", codeValue: "1", color: "#0050aa" };
  it("uloží vlastní barvu a obrázek, starší karty bez obrázku zůstanou platné a nic jiného nepustí", () => {
    expect(walletItemSchema.parse(card)).toMatchObject({ image: null, color: "#0050aa" });
    for (const over of [{ color: "red" }, { color: "#0050aa;x" }, { image: "https://zly.cz/a.png" }, { image: "data:image/svg+xml;base64,AAAA" }, { image: `data:image/webp;base64,${"A".repeat(24_000)}` }]) {
      expect(walletItemSchema.safeParse({ ...card, ...over }).success, JSON.stringify(over).slice(0, 60)).toBe(false);
    }
  });
  it("největší obrázek se po zašifrování vejde do databáze", () => {
    const image = `data:image/webp;base64,${Buffer.alloc(CARD_BYTES).toString("base64")}`;
    const item = walletItemSchema.parse({ ...card, image });
    expect(createWalletCrypto("x".repeat(40))!.seal(card.id, item).length).toBeLessThan(40_000);
  });
});
