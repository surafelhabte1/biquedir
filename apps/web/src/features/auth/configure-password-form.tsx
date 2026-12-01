"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Notice, PasswordInput } from "../../components/ui";
import { completeCredentialSetup } from "./credential-setup-actions";
import { useT } from "../../i18n/client";

export function ConfigurePasswordForm({ phone, token }: { phone: string; token: string }) {
  const t = useT();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmation) { setError(t("Passwords do not match.")); return; }
    setPending(true);
    const result = await completeCredentialSetup(phone, token, password);
    setPending(false);
    if (!result.ok) { setError(t(result.message)); return; }
    router.replace("/login?setup=complete");
  }

  if (!phone || !token) return <Notice tone="error">{t("Phone verification is missing or expired. Start again from the password setup page.")}</Notice>;
  return (
    <form onSubmit={(event) => void submit(event)} aria-busy={pending}>
      <Field id="new-password" label={t("Create password")} required hint={t("At least 8 characters, including an uppercase letter, number, and special character.")}>
        <PasswordInput id="new-password" name="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} disabled={pending} onChange={(event) => setPassword(event.target.value)} />
      </Field>
      <Field id="confirm-password" label={t("Confirm password")} required>
        <PasswordInput id="confirm-password" name="confirmPassword" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmation} disabled={pending} onChange={(event) => setConfirmation(event.target.value)} />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" disabled={pending}>{pending ? t("Saving password...") : t("Save password")}</Button>
    </form>
  );
}
