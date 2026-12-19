"use client"; import { useT } from "../../i18n/client";

import { useState, type FormEvent } from "react";
import { Button, Field, Input, Notice, Select } from "../../components/ui";
import { EvidenceUpload } from "../../components/ui/evidence-upload";
import { ProfilePhotoPicker, profilePhotoUrl } from "../../components/ui/profile-photo";
import { edirAction } from "./actions";
import { apiMessage } from "../../i18n/api-message";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
import { EdirValidation } from "../../../../../packages/validation/src/index.ts";

type Values = {
  name: string;
  role: EdirContracts.Membership["role"];
  status: "ACTIVE" | "INACTIVE";
  phone: string;
  alternatePhone: string;
  identityType: string;
  identityValue: string;
};


export function MemberEditDialog({
  tenantId,
  membership,
  roleEditable,
  onCancel,
  onUpdated,
}: {
  tenantId: string;
  membership: EdirContracts.Membership;
  roleEditable: boolean;
  onCancel: () => void;
  onUpdated: (membership: EdirContracts.Membership) => void;
}) { const t = useT();
  const [values, setValues] = useState<Values>({
    name: [membership.person.givenName, membership.person.fatherName, membership.person.grandfatherName]
      .filter(Boolean).join(" "),
    role: membership.role,
    status: membership.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    // A household with a successor shows the successor's own number.
    phone: (membership.householdPhones ? membership.householdPhones.successorPhone : membership.person.phone) ?? "",
    alternatePhone: membership.person.alternatePhone ?? "",
    identityType: membership.person.identityType ?? "",
    identityValue: membership.person.identityValue ?? "",
  });
  // A household with a successor: the phone here is the successor's number and is
  // saved through the successor rules (original household numbers keep signing in).
  const successorPhones = membership.householdPhones ?? null;
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // undefined: unchanged; a file id: the new photo; null: remove the current photo.
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  // After a succession the photo is the successor's: they head the household now.
  const photoOwner = membership.currentHead
    ? { userId: membership.currentHead.userId, updatedAt: membership.currentHead.profilePhotoUpdatedAt }
    : { userId: membership.userId, updatedAt: membership.person.profilePhotoUpdatedAt ?? null };
  const successorName = membership.currentHead
    ? [membership.currentHead.givenName, membership.currentHead.fatherName, membership.currentHead.grandfatherName].filter(Boolean).join(" ")
    : "";
  const currentPhoto = photoOwner.updatedAt ? profilePhotoUrl(photoOwner.userId, photoOwner.updatedAt) : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Email is left out rather than sent empty: an officer cannot see it, and an
    // address a platform administrator recorded must survive this save.
    const parsed = EdirValidation.MembershipUpdate.safeParse({
      name: values.name,
      role: values.role,
      status: values.status,
      phone: values.phone || null,
      alternatePhone: values.alternatePhone || null,
      identityType: values.identityType || null,
      identityValue: values.identityValue || null,
      ...(photo !== undefined ? { profilePhotoFileId: photo } : {}),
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
      let successorPhoneChanged = false;
      if (successorPhones && parsed.data.phone && parsed.data.phone !== (successorPhones.successorPhone ?? "")) {
        const phoneResult = await edirAction(tenantId, "householdSuccessorPhone", membership.workspaceId, {
          membershipId: membership.membershipId,
          body: { phone: parsed.data.phone },
        });
        if (!phoneResult.ok) {
          setErrors({ phone: apiMessage(t, phoneResult.message) });
          return;
        }
        successorPhoneChanged = true;
      }
      // The successor's number is saved by the step above, not on the original head's record.
      const { phone: _phone, alternatePhone: _alternatePhone, ...withoutPhones } = parsed.data;
      const result = await edirAction(tenantId, "updateMember", membership.workspaceId, {
        membershipId: membership.membershipId,
        body: successorPhones ? withoutPhones : parsed.data,
      });
      if (!result.ok) {
        setError(apiMessage(t, result.message));
        return;
      }
      const updated = result.value as EdirContracts.Membership;
      onUpdated(successorPhoneChanged ? { ...updated, phoneVerificationRequired: true } : updated);
    } catch {
      setError(t("We couldn't update this member. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ui-form edir-member-edit-form" noValidate onSubmit={(event) => void submit(event)}>
      <h3>{t("Edit member information")}</h3>
      <div className="ui-form-grid">
        <Field required id="member-edit-name" label={t("Full name")} error={errors.name}>
          <Input
            name="name" placeholder="Dawit Bekele Tadesse" required minLength={2} maxLength={200}
            value={values.name} disabled={busy}
            onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
          />
        </Field>
        {successorPhones ? <>
          <Field required id="member-edit-phone" label={t("Successor phone number")} error={errors.phone} hint={t("A new number must be verified by the member with an SMS code before signing in.")}>
            <Input
              name="phone" type="tel" placeholder="+251911223344" required maxLength={64}
              value={values.phone} disabled={busy}
              onChange={(event) => setValues((current) => ({ ...current, phone: event.target.value }))}
            />
          </Field>
          <Field id="member-edit-alternatePhone" label={t("Original household phone number")}>
            <Input name="alternatePhone" type="tel" value={successorPhones.originalPhone || values.alternatePhone} disabled readOnly />
          </Field>
        </> : <>
        <Field required id="member-edit-phone" label={t("Phone number")} error={errors.phone} hint={t("A new number must be verified by the member with an SMS code before signing in.")}>
          <Input
            name="phone" type="tel" placeholder="+251911223344" required maxLength={64}
            value={values.phone} disabled={busy}
            onChange={(event) => setValues((current) => ({ ...current, phone: event.target.value }))}
          />
        </Field>
        <Field id="member-edit-alternatePhone" label={t("Additional phone number")} optional
          error={errors.alternatePhone}>
          <Input
            name="alternatePhone" type="tel" maxLength={64}
            value={values.alternatePhone} disabled={busy}
            onChange={(event) => setValues((current) => ({ ...current, alternatePhone: event.target.value }))}
          />
        </Field>
        </>}
        <Field id="member-edit-role" label={t("Role")} required error={errors.role} hint={!roleEditable ? t("Your own EDIR role is read-only.") : undefined}>
          <Select
            name="role"
            required
            value={values.role}
            disabled={busy || !roleEditable}
            onChange={(event) => setValues((current) => ({ ...current, role: event.target.value as Values["role"] }))}
          >
            <option value="SECRETARY">{t("Secretary")}</option>
            <option value="COLLECTOR">{t("Collector")}</option>
            <option value="CHAIRPERSON">{t("Chairperson")}</option>
            <option value="MEMBER">{t("Member")}</option>
          </Select>
        </Field>
        <Field id="member-edit-status" label={t("EDIR account status")} hint={!roleEditable ? t("Your own EDIR account status is read-only.") : undefined}>
          <Select
            name="status"
            required
            value={values.status}
            disabled={busy || !roleEditable}
            onChange={(event) => setValues((current) => ({ ...current, status: event.target.value as Values["status"] }))}
          >
            <option value="ACTIVE">{t("Active")}</option>
            <option value="INACTIVE">{t("Inactive")}</option>
          </Select>
        </Field>
        {roleEditable || membership.currentHead
          ? <ProfilePhotoPicker
              id="member-edit-profilePhoto" tenantId={tenantId} disabled={busy}
              value={typeof photo === "string" ? photo : undefined}
              onChange={(fileId) => setPhoto(fileId)}
              currentSrc={currentPhoto}
              currentRemoved={photo === null}
              onRemoveCurrent={() => setPhoto(null)}
              onKeepCurrent={() => setPhoto(undefined)}
              label={successorName ? t("Successor's profile photo") : undefined}
              hint={successorName
                ? t("Photo of {name}, who heads this household now. Saved without a member request.", { name: successorName })
                : t("JPEG, PNG or WebP, up to 3 MB. Saved without a member request.")}
            />
          : <Field id="member-edit-profilePhoto" label={t("Profile photo")} hint={t("Another officer must change your own photo.")}>
              <Input value={currentPhoto ? t("Photo on file") : t("No photo")} disabled readOnly />
            </Field>}
        <Field id="member-edit-identityType" label={t("Identifier type")} optional error={errors.identityType}>
          <Select
            name="identityType"
            value={values.identityType}
            disabled={busy}
            onChange={(event) => setValues((current) => ({ ...current, identityType: event.target.value }))}
          >
            <option value="">{t("No identifier")}</option>
            {EdirValidation.MemberIdentifierTypeSchema.options.map((type) => <option key={type} value={type}>{type}</option>)}
          </Select>
        </Field>
        <EvidenceUpload
          id="member-edit-identityValue"
          tenantId={tenantId}
          label={t("ID photo")}
          hint={t("Upload a photo of the ID (JPEG, PNG or PDF).")}
          preview
          value={values.identityValue || undefined}
          onChange={(fileId) => setValues((current) => ({ ...current, identityValue: fileId ?? "" }))}
          disabled={busy}
        />
      </div>
      <p className="ui-help">{t("Index and joining date are fixed membership records and cannot be changed here.")}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="ui-dialog-footer">
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>{t("Cancel")}</Button>
        <Button type="submit" disabled={busy}>{busy ? t("Saving...") : t("Save changes")}</Button>
      </div>
    </form>
  );
}
