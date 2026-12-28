import { getTranslations } from "next-intl/server";
import { TERMS_VERSION } from "@/lib/consents";

const sections = {
  terms: ["service", "account", "advice", "prices", "license", "changes"],
  privacy: ["controller", "guest", "data", "wallet", "sharing", "health", "purpose", "ai", "products", "processors", "retention", "rights", "cookies"],
} as const;

export async function LegalPage({ page }: { page: keyof typeof sections }) {
  const t = await getTranslations("legal");
  const operator = process.env.OPERATOR_NAME?.trim() || t("missing");
  const contact = process.env.OPERATOR_EMAIL?.trim() || t("missing");
  return (
    <article className="grid max-w-prose gap-8">
      <div className="grid gap-3">
        <h1>{t(`${page}.title`)}</h1>
        <p className="text-muted-foreground">{t("version", { version: TERMS_VERSION })}</p>
        <p className="font-semibold">{t("draft")}</p>
      </div>
      {sections[page].map((s) => (
        <section key={s} className="grid gap-2">
          <h2 className="text-2xl">{t(`${page}.${s}.title`)}</h2>
          <p>{t(`${page}.${s}.text`, { operator, contact })}</p>
        </section>
      ))}
    </article>
  );
}
