import { describe, expect, it } from "vitest";
import { listItemSchema, type ListItem } from "@/lib/schemas";
import { addDish, totals, type Need } from "@/lib/shopping-list";

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const need = (name: string, amount: number, unit: Need["unit"] = "pcs"): Need => ({ name, amount, unit, category: "pantry" });
const add = (items: ListItem[], dish: string, ...needs: Need[]) => addDish(items, dish, needs, id).items;

describe("suroviny z více jídel", () => {
  const svickova = add([], "Svíčková", need("Bobkový list", 1), need("Smetana", 160, "ml"));

  it("stejná surovina dostane druhý tag místo druhého řádku", () => {
    const both = add(svickova, "Kulajda", need("bobkový list", 2));
    expect(both).toHaveLength(2);
    expect(both[0]!.uses).toEqual([{ dish: "Svíčková", amount: 1, unit: "pcs" }, { dish: "Kulajda", amount: 2, unit: "pcs" }]);
    expect(totals(both[0]!.uses)).toEqual([{ amount: 3, unit: "pcs" }]);
  });
  it("stejné jídlo znovu množství přepíše, nezdvojí", () => {
    expect(add(svickova, "svíčková", need("Bobkový list", 4))[0]!.uses).toEqual([{ dish: "svíčková", amount: 4, unit: "pcs" }]);
  });
  it("koupená položka a ručně zvýšený počet se neslučují", () => {
    expect(add(svickova.map((i) => ({ ...i, done: true })), "Kulajda", need("Bobkový list", 1))).toHaveLength(3);
    expect(add(svickova.map((i) => ({ ...i, uses: [], quantity: 3 })), "Kulajda", need("Bobkový list", 1))).toHaveLength(3);
  });
  it("zaokrouhlí až součet a různé jednotky nesčítá", () => {
    expect(totals([{ dish: "a", amount: 0.5, unit: "pcs" }, { dish: "b", amount: 0.5, unit: "pcs" }, { dish: "c", amount: 3, unit: "g" }]))
      .toEqual([{ amount: 1, unit: "pcs" }, { amount: 3, unit: "g" }]);
  });
  it("ukládá jen změněné a starší položky bez jídel projdou", () => {
    expect(addDish(svickova, "Kulajda", [need("Smetana", 1, "ml")], id).changed.map((i) => i.name)).toEqual(["Smetana"]);
    expect(listItemSchema.parse({ ...svickova[0], uses: undefined }).uses).toEqual([]);
  });
});
