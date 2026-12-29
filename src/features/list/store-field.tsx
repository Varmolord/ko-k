import { useTranslations } from "next-intl";
import { Choice } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { useUserData } from "@/components/user-data";
import { sameStore } from "@/lib/deals";
import { storeOfCard } from "@/lib/stores";

const MAX_STORES = 8;

/** Obchody, které člověk zná: ze seznamu, z profilu a z peněženky. */
export function useKnownStores(first: string[]): string[] {
  const { wallet, data: { profile } } = useUserData();
  return [...first, ...profile.stores, ...wallet.map((w) => (w.kind === "card" ? storeOfCard(w.name) : w.store))]
    .reduce<string[]>((all, s) => (all.some((x) => sameStore(x, s)) ? all : [...all, s]), []).slice(0, MAX_STORES);
}

/** Zapsaný obchod sjednotí se známým, aby "lidl" a "Lidl" nebyly dva. */
export const cleanStore = (typed: string, known: string[]): string | null => {
  const text = typed.trim().slice(0, 60);
  return (known.find((s) => sameStore(s, text)) ?? text) || null;
};

export function StoreField({ known, value, none, onChange }: { known: string[]; value: string; /** Popisek volby bez obchodu. */ none: string; onChange: (store: string) => void }) {
  const t = useTranslations();
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-1 font-semibold">{t("list.store")}</legend>
      <div className="flex flex-wrap gap-2">
        {["", ...known].map((s) => (
          <Choice key={s} type="radio" name="obchod" checked={s ? sameStore(s, value) : !value.trim()} onChange={() => onChange(s)}>{s || none}</Choice>
        ))}
      </div>
      <Input value={value} onChange={(e) => onChange(e.target.value)} maxLength={60} aria-label={t("comfort.edit.otherStore")} placeholder={t("comfort.edit.otherStore")} autoComplete="off" />
    </fieldset>
  );
}
