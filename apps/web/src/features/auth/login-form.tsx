"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "../../lib/auth/client";
import { Button, Field, Input, Notice, PasswordInput } from "../../components/ui";
import { EthiopianPhoneSchema } from "../../../../../packages/validation/src/shared/workspace.js";
import { useT } from "../../i18n/client";
import { FRESH_SIGN_IN_KEY } from "../edir/amount-setup-reminder";

export function LoginForm() {
  const t = useT();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [identifierTouched, setIdentifierTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const showPhoneFormatError = (identifierTouched || submitAttempted)
    && !!identifier.trim()
    && !identifier.includes("@")
    && !EthiopianPhoneSchema.safeParse(identifier.trim()).success;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const loginIdentifier = String(fields.get("identifier")).trim();
    setIdentifier(loginIdentifier);
    setSubmitAttempted(true);
    if (!loginIdentifier.includes("@") && !EthiopianPhoneSchema.safeParse(loginIdentifier).success) {
      setError("");
      return;
    }
    setPending(true);
    setError("");
    try {
      const password = String(fields.get("password"));
      const result = loginIdentifier.includes("@")
        ? await authClient.signIn.email({ email: loginIdentifier, password })
        : await authClient.signIn.username({ username: loginIdentifier, password });
      if (result.error) {
        let message = t("Unable to sign in. Check your email or phone number and password, then try again.");
        if (result.error.code === "FORMER_HOUSEHOLD_HEAD") {
          // Falls through to setPending(false) below so the button is usable again.
          message = t("This household now has a new head. Sign in with the successor's account.");
        } else if (result.error.code === "SUCCESSOR_VERIFICATION_REQUIRED") {
          router.push(`/setup-password?reason=successor&phone=${encodeURIComponent(loginIdentifier)}`);
          return;
        }
        if (result.error.code !== "FORMER_HOUSEHOLD_HEAD" && !loginIdentifier.includes("@")) {
          try {
            const statusResponse = await fetch("/api/registration-requests/login-status", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ phone: loginIdentifier }),
              cache: "no-store",
            });
            const status = await statusResponse.json().catch(() => null) as { pending?: boolean } | null;
            if (statusResponse.ok && status?.pending) {
              message = t("Your registration is awaiting platform approval. You can sign in after it has been approved.");
            }
          } catch {
            // Preserve the regular sign-in error when the status check is unavailable.
          }
        }
        setError(message);
      } else {
        // The first EDIR page after sign-in may remind officers about unfinished Amount settings.
        try { sessionStorage.setItem(FRESH_SIGN_IN_KEY, "1"); } catch { /* storage unavailable */ }
        router.replace("/welcome");
        return;
      }
    } catch {
      setError(t("Unable to sign in. Please try again."));
    }
    setPending(false);
  }
  return (
    <form onSubmit={submit} aria-busy={pending}>
      <Field required id="identifier" label={t("Email or phone number")} error={showPhoneFormatError ? t("Enter 09 or 07 followed by 8 digits, or +2519 or +2517 followed by 8 digits.") : undefined}><Input
        id="identifier"
        name="identifier"
        type="text"
        autoComplete="username"
        required
        disabled={pending}
        value={identifier}
        onChange={(event) => { setIdentifier(event.target.value); setError(""); }}
        onBlur={() => setIdentifierTouched(true)}
      /></Field>
      <Field id="password" label={t("Password")}><PasswordInput
        id="password"
        name="password"
        autoComplete="current-password"
        required
        disabled={pending}
      /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" disabled={pending}>
        {pending ? t("Signing in...") : t("Sign in")}
      </Button>
    </form>
  );
}
