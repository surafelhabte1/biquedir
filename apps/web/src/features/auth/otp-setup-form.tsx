"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Notice } from "../../components/ui";
import { EthiopianPhoneSchema } from "../../../../../packages/validation/src/shared/workspace.js";
import { requestCredentialOtp, verifyCredentialOtp } from "./credential-setup-actions";

export function OtpSetupForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [demoCode, setDemoCode] = useState("");
  const [error, setError] = useState("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedPhone = EthiopianPhoneSchema.safeParse(phone.trim());
    if (!parsedPhone.success) { setError("Enter a valid registered phone number."); return; }
    setPending(true); setError("");
    const result = await requestCredentialOtp(parsedPhone.data);
    setPending(false);
    if (!result.ok) { setError(result.message); return; }
    setPhone(parsedPhone.data);
    setDemoCode(result.demoCode ?? "");
    setSent(true);
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) { setError("Enter the six-digit OTP."); return; }
    setPending(true); setError("");
    const result = await verifyCredentialOtp(phone.trim(), code);
    setPending(false);
    if (!result.ok) { setError(result.message); return; }
    if (!result.token) { setError("Phone verification did not complete. Request a new OTP."); return; }
    router.push(`/configure-password?phone=${encodeURIComponent(phone.trim())}&token=${encodeURIComponent(result.token)}`);
  }

  return (
    <form onSubmit={(event) => void (sent ? verify(event) : send(event))} aria-busy={pending} noValidate>
      <Field id="setup-phone" label="Registered phone number" required>
        <Input id="setup-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} disabled={pending || sent} onChange={(event) => setPhone(event.target.value)} />
      </Field>
      {sent && <>
        {/* <Notice tone="info">Demo OTP for local testing: <strong>{demoCode}</strong></Notice> */}
        <Field id="setup-otp" label="One-time password" required>
          <Input id="setup-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} disabled={pending} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} />
        </Field>
      </>}
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" disabled={pending}>{pending ? "Please wait…" : sent ? "Verify phone" : "Send OTP"}</Button>
      {sent && <Button type="button" variant="ghost" disabled={pending} onClick={() => { setSent(false); setCode(""); setDemoCode(""); setError(""); }}>Change phone number</Button>}
    </form>
  );
}
