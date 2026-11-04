"use client";

import { useState, type FormEvent } from "react";
import { RegistrationRequestSchema } from "../../../../../packages/validation/src/platform/index.js";
import { Button, Field, Input, Notice, PasswordInput } from "../../components/ui";

type Product = "EDIR" | "EQUB";
type Values = { name: string; description: string; administratorName: string; administratorPhone: string; password: string };
type FieldName = keyof Values;

const emptyValues: Values = { name: "", description: "", administratorName: "", administratorPhone: "", password: "" };
const fieldForIssue: Record<string, FieldName> = {
  name: "name",
  description: "description",
  "administrator.name": "administratorName",
  "administrator.phone": "administratorPhone",
  password: "password",
};

export function RegistrationForm() {
  const [product, setProduct] = useState<Product>("EDIR");
  const [values, setValues] = useState<Values>(emptyValues);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const parse = (current: Values) => RegistrationRequestSchema.safeParse({
    product,
    name: current.name,
    ...(current.description.trim() ? { description: current.description } : {}),
    administrator: { name: current.administratorName, phone: current.administratorPhone },
    password: current.password,
  });
  function fieldError(field: FieldName) {
    if (!touched[field]) return undefined;
    const result = parse(values);
    if (result.success) return undefined;
    return result.error.issues.find((issue) => fieldForIssue[issue.path.map(String).join(".")] === field)?.message;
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
    setTouched({ name: true, description: true, administratorName: true, administratorPhone: true, password: true });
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
      if (!response.ok) throw new Error(typeof payload?.message === "string" ? payload.message : "We couldn't submit the request. Please try again.");
      setSubmitted(true);
      setValues(emptyValues);
      setTouched({});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't submit the request. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="registration-flow">
      <div className="registration-tabs" role="tablist" aria-label="Choose product">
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
            {option}
          </button>
        ))}
      </div>
      <div id="registration-panel" role="tabpanel" aria-labelledby={`register-tab-${product.toLowerCase()}`}>
        <p className="intro registration-intro">Request a {product} account. The BIQUEDIR team will review your request and contact you before access is enabled.</p>
        {submitted && <Notice tone="success">Your {product} registration request was submitted for review. If approved, the administrator can sign in with the phone number and password submitted here.</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        <form onSubmit={(event) => void submit(event)} aria-busy={pending} noValidate>
          <Field id="registration-name" label={`${product} name`} required error={fieldError("name")}>
            <Input name="name" required maxLength={200} value={values.name} disabled={pending} onChange={(event) => update("name", event.target.value)} onBlur={() => touch("name")} />
          </Field>
          <Field id="registration-description" label="Description" optional error={fieldError("description")}>
            <Input name="description" maxLength={1000} value={values.description} disabled={pending} onChange={(event) => update("description", event.target.value)} onBlur={() => touch("description")} />
          </Field>
          <Field id="registration-administrator-name" label="Admin name" required error={fieldError("administratorName")}>
            <Input name="administratorName" required maxLength={200} value={values.administratorName} disabled={pending} onChange={(event) => update("administratorName", event.target.value)} onBlur={() => touch("administratorName")} />
          </Field>
          <Field id="registration-administrator-phone" label="Admin phone number" required hint="Use 09 or 07 followed by 8 digits, or +2519 or +2517 followed by 8 digits." error={fieldError("administratorPhone")}>
            <Input name="administratorPhone" type="tel" inputMode="tel" required maxLength={13} value={values.administratorPhone} disabled={pending} onChange={(event) => update("administratorPhone", event.target.value)} onBlur={() => touch("administratorPhone")} />
          </Field>
          <Field id="registration-password" label="Password" required error={fieldError("password")}>
            <PasswordInput name="password" autoComplete="new-password" required minLength={8} maxLength={128} value={values.password} disabled={pending} onChange={(event) => update("password", event.target.value)} onBlur={() => touch("password")} />
          </Field>
          <Button type="submit" disabled={pending}>{pending ? "Submitting…" : `Submit ${product} request`}</Button>
        </form>
      </div>
      <p className="registration-login-link">Already registered? <a href="/login">Sign in</a></p>
    </div>
  );
}
