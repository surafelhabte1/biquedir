"use client";

import { useState, type FormEvent } from "react";
import { Button, Field, Input, Notice, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { edirAction } from "./actions";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
import { EdirValidation } from "../../../../../packages/validation/src/index.js";

type Values = {
  givenName: string;
  fatherName: string;
  grandfatherName: string;
  phone: string;
  identityType: string;
  identityValue: string;
};

const fields: { key: keyof Values; label: string; maxLength: number }[] = [
  { key: "givenName", label: "Given name", maxLength: 200 },
  { key: "fatherName", label: "Father name", maxLength: 200 },
  { key: "grandfatherName", label: "Grandfather name", maxLength: 200 },
  { key: "phone", label: "Phone", maxLength: 16 },
  { key: "identityType", label: "Identifier type", maxLength: 100 },
  { key: "identityValue", label: "Identifier value", maxLength: 200 },
];

export function MemberEditDialog({
  tenantId,
  workspace,
  membership,
  onClose,
  onUpdated,
}: {
  tenantId: string;
  workspace: EdirContracts.Workspace;
  membership: EdirContracts.Membership;
  onClose: () => void;
  onUpdated: (membership: EdirContracts.Membership) => void;
}) {
  const [values, setValues] = useState<Values>({
    givenName: membership.person.givenName,
    fatherName: membership.person.fatherName ?? "",
    grandfatherName: membership.person.grandfatherName ?? "",
    phone: membership.person.phone ?? "",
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
      fatherName: values.fatherName,
      grandfatherName: values.grandfatherName,
      phone: values.phone,
      identityType: values.identityType,
      identityValue: values.identityValue,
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
      const result = await edirAction(tenantId, "updateMember", workspace.workspaceId, {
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
    <Dialog title="Update member" description={workspace.name} busy={busy} onClose={onClose}>
      {error && <Notice tone="error">{error}</Notice>}
      <form noValidate onSubmit={(event) => void submit(event)}>
        <div className="ui-form-grid">
          {fields.map(({ key, label, maxLength }) => (
            <Field key={key} id={`member-edit-${key}`} label={label} required error={errors[key]}>
              {key === "identityType" ? <Select
                name={key}
                required
                value={values[key]}
                disabled={busy}
                onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
              >
                <option value="" disabled>Select identifier type</option>
                {EdirValidation.MemberIdentifierTypeSchema.options.map((type) => <option key={type} value={type}>{type}</option>)}
              </Select> : <Input
                  name={key}
                  type={key === "phone" ? "tel" : "text"}
                  required
                  minLength={key === "phone" ? undefined : 1}
                  maxLength={maxLength}
                  value={values[key]}
                  disabled={busy}
                  autoFocus={key === "givenName"}
                  onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
                />}
            </Field>
          ))}
        </div>
        <p className="ui-help">Member number, joining date, and membership status are preserved.</p>
        <div className="ui-dialog-footer">
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? "Saving..." : "Save changes"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
