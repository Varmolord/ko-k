import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import {
  sampleCards, sampleComparisons, sampleCoupons, samplePublicCoupons,
} from "@/data/samples";
import { foodIdeas } from "@/data/ideas";
import { ingredientIds } from "@/lib/foods";
import { recipeIds } from "@/lib/recipes";
import cs from "../messages/cs.json";
import en from "../messages/en.json";

type Tree = { [key: string]: string | Tree };
const flatten = (tree: Tree, prefix = ""): [string, string][] =>
  Object.entries(tree).flatMap(([k, v]) => (typeof v === "string" ? [[prefix + k, v]] : flatten(v, `${prefix}${k}.`)));
const args = (text: string) => [...text.matchAll(/\{(\w+)/g)].map((m) => m[1]).filter((a) => a && /^[a-z]/.test(a));

describe("překlady", () => {
  const csKeys = new Map(flatten(cs));
  const enKeys = new Map(flatten(en));

  it("mají v obou jazycích stejné klíče a žádný prázdný text", () => {
    expect([...enKeys.keys()].sort()).toEqual([...csKeys.keys()].sort());
    for (const text of [...csKeys.values(), ...enKeys.values()]) expect(text.trim()).not.toBe("");
  });

  it("mají stejné proměnné", () => {
    for (const [key, text] of csKeys) {
      const simple = (s: string) => [...new Set(args(s))].filter((a) => s.includes(`{${a}}`) || s.includes(`{${a},`)).sort();
      expect(simple(enKeys.get(key) ?? ""), key).toEqual(simple(text));
    }
  });

  it("pokrývají všechna ukázková data", () => {
    const today = "2026-01-01";
    const needed = [
      ...foodIdeas.flatMap((p) => [
        ...["name", "description", "term"].map((f) => `products.${p.id}.${f}`),
      ]),
      ...sampleComparisons.flatMap((s) => s.products.map((p) => `compared.${p.id}`)),
      ...[...sampleCoupons(today), ...samplePublicCoupons(today)].map((c) => `coupons.${c.id}`),
      ...sampleCards.map((c) => `stores.${c.store}`),
    ];
    for (const key of needed) expect(csKeys.has(`samples.${key}`), key).toBe(true);
  });

  it("znají každou surovinu ze slovníku i z produktů", () => {
    for (const id of [...ingredientIds, ...foodIdeas.flatMap((p) => p.ingredients)]) expect(csKeys.has(`foods.${id}`), id).toBe(true);
    for (const id of recipeIds) expect(csKeys.has(`dishes.${id}`), id).toBe(true);
  });

  it("správně skloňují česky", () => {
    const t = createTranslator({ locale: "cs", messages: cs, namespace: "home" });
    expect(t("listLeft", { count: 1 })).toBe("Na seznamu zbývá 1 položka.");
    expect(t("listLeft", { count: 3 })).toBe("Na seznamu zbývají 3 položky.");
    expect(t("listLeft", { count: 5 })).toBe("Na seznamu zbývá 5 položek.");
  });
});
