import { expect, it } from "vitest";
import type { WalletCard } from "@/lib/deals";
import { dealSearch, flyersFor } from "@/lib/flyers";

it("letáky obchodů s kartou jsou první a odkazy vedou na https", () => {
  const cards = [{ kind: "card", name: "Tesco Clubcard" }] as WalletCard[];
  const rows = flyersFor(cards);
  expect(rows.slice(0, 2).map((f) => f.store)).toEqual(["Tesco", "Albert"]);
  expect(rows.every((f) => f.url.startsWith("https://"))).toBe(true);
});
it("název zboží v odkazu zakóduje", () => {
  expect(dealSearch(" máslo & chléb ")).toBe("https://www.kupi.cz/hledej?f=m%C3%A1slo+%26+chl%C3%A9b");
});
