import { useTranslations } from "next-intl";
import { notice } from "@/components/notice";
import { useAmounts } from "@/features/list/use-amounts";
import type { ItemActions, Undo } from "@/lib/item-actions";
import type { ListItem } from "@/lib/schemas";
import type { NewItem } from "@/lib/shopping-list";

/** Přidání a odebrání, která řeknou, co se stalo, a jdou vrátit. */
export function useListSteps({ addItems, removeItems, removeUses, setDone }: Pick<ItemActions, "addItems" | "removeItems" | "removeUses" | "setDone">) {
  const t = useTranslations("comfort");
  const { total } = useAmounts();
  const undoable = (text: string, undo: Undo) => notice.show(text, { label: t("undo"), run: undo });

  const add = (inputs: NewItem[], { quiet = false, separate = false } = {}) => {
    const { results, undo } = addItems(inputs, separate);
    const of = (kind: string) => results.filter((r) => r.kind === kind);
    const [only] = results;
    if (results.length === 1 && only) {
      const { item: { name, quantity, uses } } = only;
      if (only.kind === "have") return notice.show(t("have", { name, total: total(uses) }), { label: t("separate"), run: () => add(inputs, { separate: true }) });
      if (only.kind === "full") return notice.show(t("full"));
      if (only.kind === "more") return undoable(t("more", { name, count: quantity }), undo);
      return quiet ? undefined : undoable(t("added", { name }), undo);
    }
    const [fresh, more, have] = [of("new").length, of("more").length, of("have").length];
    const text = [fresh && t("addedMany", { count: fresh }), more && t("moreMany", { count: more }), have && t("haveMany", { count: have }), of("full").length && t("full")];
    undoable(text.filter(Boolean).join(" "), undo);
  };
  return {
    add,
    tickAll: (items: ListItem[], done: boolean) => undoable(t(done ? "tickedAll" : "untickedAll"), setDone(items.map((i) => i.id), done)),
    remove: (items: { id: string; name: string }[]) => {
      const undo = removeItems(items.map((i) => i.id));
      undoable(items.length === 1 ? t("removed", { name: items[0]!.name }) : t("removedMany", { count: items.length }), undo);
    },
    removeUses: ({ id, name, uses }: ListItem, dishes: string[]) => {
      const taken = uses.filter((u) => dishes.includes(u.dish));
      undoable(taken.length === uses.length ? t("removed", { name }) : t("removedUse", { name, total: total(taken) }), removeUses(id, dishes));
    },
  };
}
