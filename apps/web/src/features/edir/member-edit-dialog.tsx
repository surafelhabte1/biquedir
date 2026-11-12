"use client";

import { useState, type FormEvent } from "react";
import { Button, Field, Input, Notice, Select } from "../../components/ui";
import { edirAction } from "./actions";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
import { EdirValidation } from "../../../../../packages/validation/src/index.js";

type Values = {
  givenName: string;
  fatherName: string;
  grandfatherName: string;
  role: EdirContracts.Membership["role"];
  phone: string;
  email: string;
  identityType: string;
  identityValue: string;
};

const textFields: { key: "givenName" | "fatherName" | "grandfatherName" | "phone" | "email" | "identityValue"; label: string; maxLength: number; required?: boolean }[] = [
  { key: "givenName", label: "Given name", maxLength: 200, required: true },
  { key: "fatherName", label: "Father name", maxLength: 200, required: true },
  { key: "grandfatherName", label: "Grandfather name", maxLength: 200, required: true },
  { key: "phone", label: "Phone number", maxLength: 16 },
  { key: "email", label: "Email", maxLength: 320 },
  { key: "identityValue", label: "Identifier value", maxLength: 200 },
];

export function MemberEditDialog({
  tenantId,
  membership,
  onCancel,
  onUpdated,
}: {
  tenantId: string;
  membership: EdirContracts.Membership;
  onCancel: () => void;
  onUpdated: (membership: EdirContracts.Membership) => void;
}) {
  const [values, setValues] = useState<Values>({
    givenName: membership.person.givenName,
    fatherName: membership.person.fatherName ?? "",
    grandfatherName: membership.person.grandfatherName ?? "",
    role: membership.role,
    phone: membership.person.phone ?? "",
    email: membership.person.email ?? "",
    identityType: membership.person.identityType ?? "",
    identityValue: membership.person.identityValue ?? "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = EdirValidation.MembershipUpdate.safeParse({
      givenName: values.givenName,
      fatherName: values.fatherName || null,
      grandfatherName: values.grandfatherName || null,
      role: values.role,
      phone: values.phone || null,
      email: values.email || null,
      identityType: values.identityType || null,
      identityValue: values.identityValue || null,
    });
    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof Values, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && field in values) nextErrors[field as keyof Values] ??= issue.message;
        else if (issue.message.includes("Identifier")) {
          nextErrors.identityType = issue.message;
          nextErrors.identityValue = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setError("");
    setBusy(true);
    try {
      const result = await edirAction(tenantId, "updateMember", membership.workspaceId, {
        membershipId: membership.membershipId,
        body: parsed.data,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onUpdated(result.value as EdirContracts.Membership);
    } catch {
      setError("We couldn't update this member. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ui-form edir-member-edit-form" noValidate onSubmit={(event) => void submit(event)}>
      <h3>Edit member information</h3>
      <div className="ui-form-grid">
        {textFields.map(({ key, label, maxLength, required }) => (
          <Field key={key} id={`member-edit-${key}`} label={label} required={required} error={errors[key]}>
            <Input
              name={key}
              type={key === "phone" ? "tel" : key === "email" ? "email" : "text"}
              required={required}
              minLength={required ? 1 : undefined}
              maxLength={maxLength}
              value={values[key]}
              disabled={busy}
              onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
            />
          </Field>
        ))}
        <Field id="member-edit-role" label="Role" required error={errors.role}>
          <Select
            name="role"
            required
            value={values.role}
            disabled={busy}
            onChange={(event) => setValues((current) => ({ ...current, role: event.target.value as Values["role"] }))}
          >
            <option value="SECRETARY">Secretary</option>
            <option value="COLLECTOR">Collector</option>
            <option value="CHAIRPERSON">Chairperson</option>
            <option value="MEMBER">Member</option>
          </Select>
        </Field>
        <Field id="member-edit-identityType" label="Identifier type" required={!!values.identityValue} error={errors.identityType}>
          <Select
            name="identityType"
            required={!!values.identityValue}
            value={values.identityType}
            disabled={busy}
            onChange={(event) => setValues((current) => ({ ...current, identityType: event.target.value }))}
          >
            <option value="">No identifier</option>
            {EdirValidation.MemberIdentifierTypeSchema.options.map((type) => <option key={type} value={type}>{type}</option>)}
          </Select>
        </Field>
      </div>
      <p className="ui-help">Index, status, and joining date are fixed membership records and cannot be changed here.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="ui-dialog-footer">
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={busy}>{busy ? "Saving..." : "Save changes"}</Button>
      </div>
    </form>
  );
}
