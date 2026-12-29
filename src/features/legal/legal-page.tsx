import { getTranslations } from "next-intl/server";
import { TERMS_VERSION } from "@/lib/consents";

const sections = {
  terms: ["service", "account", "advice", "prices", "license", "changes"],
  privacy: ["controller", "guest", "data", "wallet", "sharing", "receipts", "health", "purpose", "ai", "products", "processors", "retention", "rights", "cookies"],
} as const;

export async function LegalPage({ page }: { page: keyof typeof sections }) {
  const t = await getTranslations("legal");
  const operator = process.env.OPERATOR_NAME?.trim() || t("missing");
  const contact = process.env.OPERATOR_EMAIL?.trim() || t("missing");
  return (
    <article className="grid gap-6">
      <div className="grid gap-3">
        <h1>{t(`${page}.title`)}</h1>
        <p className="text-muted-foreground">{t("version", { version: TERMS_VERSION })}</p>
        <p className="font-semibold">{t("draft")}</p>
      </div>
      <div className="grid gap-x-12 gap-y-8 rounded-xl bg-card p-5 sm:p-8 lg:grid-cols-2">
        {sections[page].map((s) => (
          <section key={s} className="grid max-w-prose content-start gap-2">
            <h2>{t(`${page}.${s}.title`)}</h2>
            <p>{t(`${page}.${s}.text`, { operator, contact })}</p>
          </section>
        ))}
      </div>
    </article>
  );
}
