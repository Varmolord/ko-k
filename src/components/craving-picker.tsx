import Form from "next/form";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cravingSchema, type Craving } from "@/lib/schemas";
import { cn } from "@/lib/utils";

/** Pole "Na co máš dnes chuť?" a rychlé volby. selected === undefined nic nezvýrazní. */
export function CravingPicker({ selected, query = "" }: { selected?: Craving | null; query?: string }) {
  const t = useTranslations();
  const chip = "inline-flex h-11 items-center rounded-full border px-4 font-semibold";
  const on = "border-primary bg-primary text-primary-foreground";
  const off = "border-input bg-card hover:bg-accent";
  return (
    <div className="grid gap-4">
      <Form action="/doporuceni" className="flex max-w-xl gap-2">
        <Input
          key={query}
          name="q"
          type="search"
          defaultValue={query}
          maxLength={80}
          aria-label={t("home.inputLabel")}
          placeholder={t("home.placeholder")}
          className="h-13 text-lg"
        />
        <Button type="submit" className="h-13">
          {t("home.submit")}
        </Button>
      </Form>
      <ul aria-label={t("cravings.label")} className="flex flex-wrap gap-2">
        {selected !== undefined && (
          <li>
            <Link
              href="/doporuceni"
              aria-current={selected === null && !query ? "true" : undefined}
              className={cn(chip, selected === null && !query ? on : off)}
            >
              {t("cravings.all")}
            </Link>
          </li>
        )}
        {cravingSchema.options.map((c) => (
          <li key={c}>
            <Link
              href={`/doporuceni?chut=${c}`}
              aria-current={selected === c ? "true" : undefined}
              className={cn(chip, selected === c ? on : off)}
            >
              {t(`cravings.${c}`)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
