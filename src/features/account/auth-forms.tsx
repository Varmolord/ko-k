"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState, type ReactNode } from "react";
import {
  requestReset, resendConfirmation, signIn, signInWith, signUp, updatePassword, type AuthError, type FormState,
} from "@/app/ucet/actions";
import { TermsText } from "@/components/layout/account-gate";
import { Button } from "@/components/ui/button";
import { CheckRow } from "@/components/ui/check-row";
import { Input } from "@/components/ui/input";
import type { OAuthProvider } from "@/lib/supabase/config";

const link = "font-semibold text-primary underline underline-offset-4";

function Field({ label, hint, ...props }: React.ComponentProps<"input"> & { label: string; hint?: string }) {
  const hintId = hint && `${props.name}-hint`;
  return (
    <div className="grid gap-1">
      <label htmlFor={props.name} className="font-semibold">{label}</label>
      <Input id={props.name} aria-describedby={hintId} required {...props} />
      {hint && <p id={hintId} className="text-muted-foreground">{hint}</p>}
    </div>
  );
}

function FormError({ error }: { error?: AuthError }) {
  const t = useTranslations("account.errors");
  return <div role="alert">{error && <p className="font-semibold text-destructive">{t(error)}</p>}</div>;
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-lg gap-6">
      <h1>{title}</h1>
      <div className="grid gap-6 rounded-xl bg-card p-5 sm:p-8">{children}</div>
    </div>
  );
}

function SentMessage({ title, text, email }: { title: string; text: string; email?: string }) {
  return (
    <Page title={title}>
      <p role="status">{text}</p>
      {email && <Resend email={email} />}
    </Page>
  );
}

function Resend({ email }: { email: string }) {
  const t = useTranslations("account");
  const [state, setState] = useState<FormState & { pending?: boolean }>({});
  return (
    <div className="grid justify-items-start gap-2">
      <Button
        variant="outline"
        disabled={state.pending || state.done}
        onClick={async () => {
          setState({ pending: true });
          setState(await resendConfirmation(email).catch(() => ({ error: "generic" as const })));
        }}
      >
        {t("resend")}
      </Button>
      <div role="status">{state.done && t("resent")}</div>
      <FormError error={state.error} />
    </div>
  );
}

function OAuth({ providers }: { providers: OAuthProvider[] }) {
  const t = useTranslations("account");
  if (providers.length === 0) return null;
  return (
    <div className="grid gap-3">
      {providers.map((p) => (
        <form key={p} action={signInWith.bind(null, p)}>
          <Button variant="outline" className="w-full">{t(p)}</Button>
        </form>
      ))}
      <p className="text-center text-muted-foreground">{t("or")}</p>
    </div>
  );
}

export function SignUpForm({ providers }: { providers: OAuthProvider[] }) {
  const t = useTranslations("account");
  const [state, action, pending] = useActionState(signUp, {});
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  if (state.done && state.email) {
    return <SentMessage title={t("checkEmail")} text={t("signUpSent", { email: state.email })} email={state.email} />;
  }
  return (
    <Page title={t("signUp")}>
      <p>{t("signUpIntro")}</p>
      <OAuth providers={providers} />
      <form action={action} className="grid gap-5">
        <Field name="email" type="email" autoComplete="email" label={t("email")} hint={t("emailWhy")} defaultValue={state.email} />
        <Field name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} label={t("password")} hint={t("passwordHint")} />
        <div className="grid gap-1">
          <CheckRow name="terms" required checked={terms} onChange={(e) => setTerms(e.target.checked)}><TermsText /></CheckRow>
          <CheckRow name="marketing" checked={marketing} onChange={(e) => setMarketing(e.target.checked)}>{t("marketing")}</CheckRow>
        </div>
        <FormError error={state.error} />
        <Button type="submit" disabled={pending}>{t("signUp")}</Button>
      </form>
      <p>{t("haveAccount")} <Link href="/ucet/prihlaseni" className={link}>{t("signIn")}</Link></p>
    </Page>
  );
}

export function SignInForm({ providers, notice }: { providers: OAuthProvider[]; notice: "link" | "oauth" | null }) {
  const t = useTranslations("account");
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <Page title={t("signIn")}>
      {notice && <p role="status" className="rounded-md bg-secondary px-4 py-3">{t(notice === "link" ? "linkNotice" : "oauthNotice")}</p>}
      <OAuth providers={providers} />
      <form action={action} className="grid gap-5">
        <Field key={state.email} name="email" type="email" autoComplete="email" label={t("email")} defaultValue={state.email} />
        <Field name="password" type="password" autoComplete="current-password" label={t("password")} />
        <FormError error={state.error} />
        <Button type="submit" disabled={pending}>{t("signIn")}</Button>
      </form>
      {state.error === "email_not_confirmed" && state.email && <Resend email={state.email} />}
      <p><Link href="/ucet/obnova" className={link}>{t("forgot")}</Link></p>
      <p>{t("noAccount")} <Link href="/ucet/registrace" className={link}>{t("signUp")}</Link></p>
    </Page>
  );
}

export function ResetForm() {
  const t = useTranslations("account");
  const [state, action, pending] = useActionState(requestReset, {});
  if (state.done) return <SentMessage title={t("checkEmail")} text={t("resetSent", { email: state.email ?? "" })} />;
  return (
    <Page title={t("reset")}>
      <p>{t("resetIntro")}</p>
      <form action={action} className="grid gap-5">
        <Field name="email" type="email" autoComplete="email" label={t("email")} defaultValue={state.email} />
        <FormError error={state.error} />
        <Button type="submit" disabled={pending}>{t("resetSend")}</Button>
      </form>
    </Page>
  );
}

export function NewPasswordForm() {
  const t = useTranslations("account");
  const [state, action, pending] = useActionState(updatePassword, {});
  if (state.done) {
    return (
      <Page title={t("passwordSaved")}>
        <Button asChild className="justify-self-start"><Link href="/">{t("toApp")}</Link></Button>
      </Page>
    );
  }
  return (
    <Page title={t("newPassword")}>
      <form action={action} className="grid gap-5">
        <Field name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} label={t("newPassword")} hint={t("passwordHint")} />
        <Field name="again" type="password" autoComplete="new-password" label={t("passwordAgain")} />
        <FormError error={state.error} />
        <Button type="submit" disabled={pending}>{t("passwordSave")}</Button>
      </form>
    </Page>
  );
}

export function AccountsDisabled() {
  const t = useTranslations("account");
  return (
    <Page title={t("disabledTitle")}>
      <p>{t("disabled")}</p>
      <Button asChild className="justify-self-start"><Link href="/pruvodce">{t("toGuide")}</Link></Button>
    </Page>
  );
}
