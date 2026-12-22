"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, ConfirmationDialog, Field, Input, Notice } from "../../components/ui";
import { EthiopianPhoneSchema } from "../../../../../packages/validation/src/shared/workspace.ts";
import { checkCredentialAccount, requestCredentialOtp, verifyCredentialOtp } from "./credential-setup-actions";
import { useT } from "../../i18n/client";

const passwordPage = (phone: string, token: string, reset: boolean) =>
  `/configure-password?phone=${encodeURIComponent(phone)}&token=${encodeURIComponent(token)}${reset ? "&reset=1" : ""}`;

export function OtpSetupForm({ initialPhone = "" }: { initialPhone?: string } = {}) {
  const t = useT();
  const router = useRouter();
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // The phone already has an account: ask before sending a code, and after the
  // person agrees, the verified code leads to setting a new password.
  const [askReset, setAskReset] = useState<null | { phone: string; token?: string }>(null);
  const [resetConfirmed, setResetConfirmed] = useState(false);

  async function sendOtp(verifiedPhone: string) {
    setPending(true); setError("");
    const result = await requestCredentialOtp(verifiedPhone);
    setPending(false);
    if (!result.ok) { setError(t(result.message)); return; }
    setPhone(verifiedPhone);
    setSent(true);
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedPhone = EthiopianPhoneSchema.safeParse(phone.trim());
    if (!parsedPhone.success) { setError(t("Enter a valid registered phone number.")); return; }
    setPending(true); setError("");
    const check = await checkCredentialAccount(parsedPhone.data);
    setPending(false);
    if (!check.ok) { setError(t(check.message)); return; }
    if (check.accountExists) { setAskReset({ phone: parsedPhone.data }); return; }
    setResetConfirmed(false);
    await sendOtp(parsedPhone.data);
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) { setError(t("Enter the six-digit OTP.")); return; }
    setPending(true); setError("");
    const result = await verifyCredentialOtp(phone.trim(), code);
    setPending(false);
    if (!result.ok) {
      if ("existingAccountToken" in result && result.existingAccountToken) {
        // Agreed before the code was sent; otherwise (a password was set meanwhile) ask now.
        if (resetConfirmed) router.push(passwordPage(phone.trim(), result.existingAccountToken, true));
        else setAskReset({ phone: phone.trim(), token: result.existingAccountToken });
        return;
      }
      setError(t(result.message));
      return;
    }
    if (!result.token) { setError(t("Phone verification did not complete. Request a new OTP.")); return; }
    router.push(passwordPage(phone.trim(), result.token, resetConfirmed));
  }

  function confirmReset() {
    if (!askReset) return;
    const { phone: confirmedPhone, token } = askReset;
    setAskReset(null);
    setResetConfirmed(true);
    if (token) router.push(passwordPage(confirmedPhone, token, true));
    else void sendOtp(confirmedPhone);
  }

  return (
    <form onSubmit={(event) => void (sent ? verify(event) : send(event))} aria-busy={pending} noValidate>
      <Field id="setup-phone" label={t("Registered phone number")} required>
        <Input id="setup-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} disabled={pending || sent} onChange={(event) => setPhone(event.target.value)} />
      </Field>
      {sent && <>
        <Field id="setup-otp" label={t("One-time password")} required>
          <Input id="setup-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} disabled={pending} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} />
        </Field>

      </>}
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" disabled={pending}>{pending ? t("Please wait...") : sent ? t("Verify phone") : t("Send OTP")}</Button>
      {sent && <Button type="button" variant="ghost" disabled={pending} onClick={() => { setSent(false); setCode(""); setError(""); setResetConfirmed(false); }}>{t("Change phone number")}</Button>}
      {askReset && <ConfirmationDialog
        title={t("Account already exists")}
        description={t("An account already exists for this phone number. Do you want to set a new password for it?")}
        confirmLabel={t("Set new password")}
        cancelLabel={t("Cancel")}
        onCancel={() => setAskReset(null)}
        onConfirm={confirmReset}
      />}
    </form>
  );
}
