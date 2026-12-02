"use client";

import { useState, type FormEvent } from "react";
import { RegistrationRequestSchema } from "../../../../../packages/validation/src/platform/index.js";
import { Button, Field, Input, Notice } from "../../components/ui";
import { useT } from "../../i18n/client";

type Product = "EDIR" | "EQUB";
type Values = { name: string; description: string; phone: string };
type FieldName = keyof Values;

const emptyValues: Values = { name: "", description: "", phone: "" };
const fieldForIssue: Record<string, FieldName> = {
  name: "name",
  description: "description",
  phone: "phone",
};

export function RegistrationForm() {
  const t = useT();
  const [product, setProduct] = useState<Product>("EDIR");
  const [values, setValues] = useState<Values>(emptyValues);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const contactRole = t(product === "EDIR" ? "Secretary" : "Admin");

  const parse = (current: Values) => RegistrationRequestSchema.safeParse({
    product,
    name: current.name,
    ...(current.description.trim() ? { description: current.description } : {}),
    phone: current.phone,
  });
  function fieldError(field: FieldName) {
    if (!touched[field]) return undefined;
    const result = parse(values);
    if (result.success) return undefined;
    const message = result.error.issues.find((issue) => fieldForIssue[issue.path.map(String).join(".")] === field)?.message;
    return message ? t(message) : undefined;
  }
  function update(field: FieldName, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setTouched((current) => ({ ...current, [field]: true }));
    setSubmitted(false);
  }
  function touch(field: FieldName) {
    setTouched((current) => ({ ...current, [field]: true }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = parse(values);
    setTouched({ name: true, description: true, phone: true });
    if (!result.success || pending) return;

    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/registration-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(result.data),
      });
      const payload = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(typeof payload?.message === "string" ? t(payload.message) : t("We couldn't submit the request. Please try again."));
      setSubmitted(true);
      setValues(emptyValues);
      setTouched({});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("We couldn't submit the request. Please try again."));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="registration-flow">
      <div className="registration-tabs" role="tablist" aria-label={t("Choose product")}>
        {(["EDIR", "EQUB"] as const).map((option) => (
          <button
            key={option}
            id={`register-tab-${option.toLowerCase()}`}
            type="button"
            role="tab"
            aria-selected={product === option}
            aria-controls="registration-panel"
            disabled={pending}
            onClick={() => { setProduct(option); setSubmitted(false); setError(""); }}
          >
            {t(option)}
          </button>
        ))}
      </div>
      <div id="registration-panel" role="tabpanel" aria-labelledby={`register-tab-${product.toLowerCase()}`}>
        <p className="intro registration-intro">{t("Request a {product} account. The BIQUEDIR team will review your request and contact you before access is enabled.", { product: t(product) })}</p>
        {submitted && <Notice tone="success">{t("Your {product} registration request was submitted for review. If approved, the {role} can verify this phone number with the OTP and set a password.", { product: t(product), role: product === "EDIR" ? t("secretary") : t("admin") })}</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        <form onSubmit={(event) => void submit(event)} aria-busy={pending} noValidate>
          <Field id="registration-name" label={t("{product} name", { product: t(product) })} required error={fieldError("name")}>
            <Input name="name" required maxLength={200} value={values.name} disabled={pending} onChange={(event) => update("name", event.target.value)} onBlur={() => touch("name")} />
          </Field>
          <Field id="registration-description" label={t("Description")} optional error={fieldError("description")}>
            <Input name="description" maxLength={1000} value={values.description} disabled={pending} onChange={(event) => update("description", event.target.value)} onBlur={() => touch("description")} />
          </Field>
          <Field id="registration-phone" label={t("{role} phone number", { role: contactRole })} required hint={t("Use 09 or 07 followed by 8 digits, or +2519 or +2517 followed by 8 digits.")} error={fieldError("phone")}>
            <Input name="phone" type="tel" inputMode="tel" required maxLength={13} value={values.phone} disabled={pending} onChange={(event) => update("phone", event.target.value)} onBlur={() => touch("phone")} />
          </Field>
          <Button type="submit" disabled={pending}>{pending ? t("Submitting...") : t("Submit {product} request", { product: t(product) })}</Button>
        </form>
      </div>
      <p className="registration-login-link">{t("Already registered?")} <a href="/login">{t("Sign in")}</a></p>
    </div>
  );
}
