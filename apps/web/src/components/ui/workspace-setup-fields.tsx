"use client"
import { useState } from "react";
import { workspaceFormErrors } from "../../lib/workspace-form";
import { Field, Input } from "./index";

export type WorkspaceSetupProduct = "EDIR" | "EQUB";

export function WorkspaceSetupFields({
  product,
  idPrefix,
  errors = {},
  disabled = false,
}: {
  product: WorkspaceSetupProduct;
  idPrefix: string;
  errors?: Record<string, string>;
  disabled?: boolean;
}) {
  const field = (name: string) => `${idPrefix}-${name}`;
  const administratorLabel = product === "EDIR" ? "Secretary" : "Admin";
  const [values, setValues] = useState({ name: "", description: "", administratorName: "", administratorPhone: "" });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const update = (key: keyof typeof values, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setTouched((current) => ({ ...current, [key]: true }));
  };
  const touch = (key: keyof typeof values) => setTouched((current) => ({ ...current, [key]: true }));
  const validationErrors = workspaceFormErrors(product, values);
  const fieldError = (key: keyof typeof values, id: string) => touched[key]
    ? validationErrors[key]
    : errors[id] ?? errors[key];
  return <div className="ui-form-grid">
    <Field id={field("name")} label={`${product} name`} required error={fieldError("name", field("name"))} hint={`${values.name.trim().length}/200 characters; minimum 2.`}>
      <Input name="name" value={values.name} required maxLength={200} disabled={disabled} autoFocus onChange={(event) => update("name", event.target.value)} onBlur={() => touch("name")} />
    </Field>
    <Field id={field("description")} label="Description" optional error={fieldError("description", field("description"))} hint={`${values.description.length}/1000 characters`}>
      <Input name="description" value={values.description} maxLength={1000} disabled={disabled} onChange={(event) => update("description", event.target.value)} onBlur={() => touch("description")} />
    </Field>
    <Field id={field("administrator-name")} label={`${administratorLabel} name`} required error={fieldError("administratorName", field("administrator-name"))} hint={`${values.administratorName.trim().length}/200 characters; minimum 2.`}>
      <Input name="administratorName" value={values.administratorName} required maxLength={200} disabled={disabled} onChange={(event) => update("administratorName", event.target.value)} onBlur={() => touch("administratorName")} />
    </Field>
    <Field id={field("administrator-phone")} label={`${administratorLabel} phone number`} required error={fieldError("administratorPhone", field("administrator-phone"))} hint="Use 09XXXXXXXX, 07XXXXXXXX, +2517XXXXXXXX, or +2519XXXXXXXX." >
      <Input name="administratorPhone" type="tel" inputMode="tel" required maxLength={13} value={values.administratorPhone} disabled={disabled} onChange={(event) => update("administratorPhone", event.target.value)} onBlur={() => touch("administratorPhone")} />
    </Field>
  </div>;
}
