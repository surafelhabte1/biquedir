"use client"; import { useT } from "../../i18n/client";
import { addisCalendarDate } from "../../i18n/ethiopian.ts";
import { useReducer, useRef, useState, type FormEvent } from "react";
import { Dialog } from "../../components/ui/dialog";
import { Button, Field, Input, Notice, EmptyState, Select } from "../../components/ui";
import { EvidenceUpload } from "../../components/ui/evidence-upload";
import { ExistingProfilePhoto, ProfilePhotoPicker } from "../../components/ui/profile-photo";
import { formErrors, validationFieldErrors, validationMessage } from "../../components/ui/forms";
import { edirAction } from "./actions";
import { EdirValidation, PlatformValidation, SharedValidation } from "../../../../../packages/validation/src/index.ts";
import {
  initialMemberWorkflow,
  memberWorkflow,
  personName,
} from "./workflow-state";
import type {
  EdirContracts,
  PersonIdentity,
  PersonLookupResult,
  PersonCandidate,
} from "../../../../../packages/contracts/src/index.ts";
import type { Operation } from "../../lib/edir";

export function MemberDialog({
  tenantId,
  workspace,
  actions,
  registrationDateRange,
  onClose,
  onAdded,
  onAlreadyRegistered,
  onPersonSelected,
  onBusyChange,
  createOnly = false,
}: {
  tenantId: string;
  workspace: EdirContracts.Workspace;
  actions: EdirContracts.AvailableActions;
  registrationDateRange?: { minimum: string | null; maximum: string | null };
  onClose: () => void;
  onAdded?: (membership: EdirContracts.Membership) => void;
  onAlreadyRegistered?: () => void;
  onPersonSelected?: (person: PersonCandidate) => void;
  onBusyChange?: (busy: boolean) => void;
  createOnly?: boolean;
}) { const t = useT();
  const initialState = onPersonSelected && !createOnly
    ? initialMemberWorkflow
    : createOnly
      ? { ...initialMemberWorkflow, step: "create" as const }
      : initialMemberWorkflow;
  const [state, dispatch] = useReducer(memberWorkflow, initialState);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // The ID is captured as a photo; its uploaded file reference is stored in the existing
  // identityValue field (no schema change).
  const [idPhoto, setIdPhoto] = useState<string | undefined>(undefined);
  // Optional profile photo, uploaded when chosen and attached to the registration.
  const [profilePhoto, setProfilePhoto] = useState<string | undefined>(undefined);
  // The number's owner already has an approved photo (from any EDIR or EQUB).
  const [hasExistingPhoto, setHasExistingPhoto] = useState(false);
  const today = addisCalendarDate();
  const defaultJoinDate = registrationDateRange?.minimum && today < registrationDateRange.minimum
      ? registrationDateRange.minimum
      : today;
  /**
   * A member is one account, keyed on their number, so that is asked before
   * anything is typed twice. An account that already exists is referenced; only
   * a number nobody holds leads to the registration form.
   */
  async function lookupPhone(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const phone = SharedValidation.EthiopianPhoneSchema.safeParse(
      String(new FormData(form).get("phone") ?? ""),
    );
    if (!phone.success) {
      setErrors({ "lookup-phone": validationMessage(phone.error.issues) });
      return;
    }
    setErrors({});
    setError("");
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    onBusyChange?.(true);
    try {
      const response = await fetch(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/edir`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: phone.data, scopeId: workspace.workspaceId }),
        },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setError(body?.message ?? t("We couldn't check that number."));
        return;
      }
      if (body.alreadyEnrolled) {
        // Already a member here, so there is nothing to add. Changing what they
        // pay is a different action on their existing membership.
        setError(body.enrolledLabel ? t("This number is already {label} of this Edir.", { label: body.enrolledLabel }) : t("This number is already a member of this Edir."));
        return;
      }
      setHasExistingPhoto(Boolean(body.user?.profilePhotoUpdatedAt));
      if (body.status === "NEW") dispatch({ type: "resolvedNew", phone: body.phone });
      else dispatch({
        type: "resolvedExisting",
        phone: body.phone,
        userId: body.user.userId,
        name: [body.user.givenName, body.user.fatherName, body.user.grandfatherName]
          .filter((part: unknown): part is string => typeof part === "string" && part.trim().length > 0)
          .join(" ") || null,
      });
    } catch {
      setError(t("We couldn't check that number."));
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  async function run(
    operation: Operation,
    body: unknown,
    complete: (value: unknown) => void | Promise<void>,
  ) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      const result = await edirAction(
        tenantId,
        operation,
        workspace.workspaceId,
        body,
      );
      if (result.ok) await complete(result.value);
      else setError(result.message);
    } catch {
      setError(t("We couldn't complete this action. Please try again."));
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  function validated(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      invalid = formErrors(form);
    setErrors(invalid);
    if (Object.keys(invalid).length) {
      form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus();
      return null;
    }
    return new FormData(form);
  }
  function back() {
    dispatch({ type: "back" });
    setErrors({});
    setError("");
  }
  function select(person: PersonCandidate) {
    if (onPersonSelected) onPersonSelected(person);
    else dispatch({ type: "select", person });
    setError("");
  }
  const title =
    state.step === "create"
      ? onPersonSelected ? t("Create a person") : t("Add member")
      : state.step === "registration"
        ? t("Register membership")
        : t("Add member");
  const content = (
    <>
      {error && <Notice tone="error">{error}</Notice>}
      {state.step === "search" && (
        <>
          {actions.findPerson && (
            <form
              noValidate
              onSubmit={(e) => {
                const f = validated(e);
                if (!f) return;
                const parsed = PlatformValidation.PersonLookupSchema.safeParse({
                  name: String(f.get("name") ?? "").trim(),
                  limit: 20,
                });
                if (!parsed.success) {
                  setErrors(validationFieldErrors(parsed.error.issues, { name: "person-search" }));
                  return;
                }
                void run("lookup", parsed.data, (value) => {
                  const v = value as PersonLookupResult;
                  dispatch({
                    type: "searchResults",
                    candidates: v.candidates,
                    hasMore: v.hasMore,
                  });
                });
              }}
            >
              <div className="ui-search-row">
                <Field required
                  id="person-search"
                  label={t("Find a person")}
                  hint={t("Search names already recorded for your organization.")}
                  error={errors["person-search"]}
                >
                  <Input
                    name="name"
                    type="search"
                    required
                    minLength={2}
                    maxLength={200}
                    disabled={busy}
                    autoFocus
                  />
                </Field>
                <Button type="submit" disabled={busy}>
                  {busy ? t("Searching...") : t("Search")}
                </Button>
              </div>
            </form>
          )}
          {state.searched && !state.candidates.length && (
            <EmptyState title={t("No matching people")}>
              {t("Try another name, or create a person if they are not yet recorded.")}
            </EmptyState>
          )}
          {!!state.candidates.length && (
            <>
              <p className="ui-help">
                Choose the correct person. A matching name alone does not
                confirm identity.
              </p>
              <ul className="ui-candidates">
                {state.candidates.map((candidate) => (
                  <li key={candidate.userId}>
                    <strong>{personName(candidate)}</strong>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      aria-label={`Select ${personName(candidate)}`}
                      onClick={() => select(candidate)}
                    >
                      Select
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {state.hasMore && (
            <p className="ui-help">
              {t("More matches are available. Refine the name to narrow your search.")}
            </p>
          )}
          <div className="ui-dialog-footer">
            {actions.createPerson && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  dispatch({ type: "create" });
                  setErrors({});
                  setError("");
                }}
              >
                Create new person
              </Button>
            )}
          </div>
        </>
      )}
      {state.step === "phone" && (
        <form noValidate onSubmit={lookupPhone}>
          <Field required
            id="lookup-phone"
            label={t("Phone number")}
            hint={t("One account per member, so this is checked first.")}
            error={errors["lookup-phone"]}
          >
            <Input name="phone" type="tel" required maxLength={64} disabled={busy} autoFocus placeholder="09xxxxxxxx" />
          </Field>
          <div className="ui-dialog-footer">
            <Button disabled={busy}>{busy ? t("Checking...") : t("Next")}</Button>
          </div>
        </form>
      )}
      {state.step === "create" && (
        <form
          noValidate
          onSubmit={(e) => {
            const f = validated(e);
            if (!f) return;
            if (!onPersonSelected) {
              const text = (key: string) => {
                const value = String(f.get(key) ?? "").trim();
                return value === "" ? undefined : value;
              };
              const parsed = EdirValidation.MemberRegistrationCreate.safeParse({
                name: f.get("name"),
                phone: f.get("phone"),
                alternatePhone: text("alternatePhone"),
                identityType: text("identityType"),
                identityValue: text("identityValue"),
                role: text("role"),
              });
              if (!parsed.success) {
                const nextErrors: Record<string, string> = {};
                for (const issue of parsed.error.issues) {
                  const key = issue.path[0];
                  if (typeof key === "string") {
                    const fieldId = `person-${key}`;
                    nextErrors[fieldId] ??= issue.message;
                  }
                }
                setErrors(nextErrors);
                return;
              }
              setErrors({});
              const { role, ...personInput } = parsed.data;
              void run("memberPerson", personInput, async (value) => {
                const person = value as PersonIdentity;
                const registration = await edirAction(tenantId, "register", workspace.workspaceId, {
                  phone: personInput.phone,
                  joinDate: String(f.get("joinDate") ?? ""),
                  ...(role && role !== "MEMBER" ? { role } : {}),
                  ...(profilePhoto ? { profilePhotoFileId: profilePhoto } : {}),
                });
                if (registration.ok) {
                  onAdded?.(registration.value as EdirContracts.Membership);
                } else if (/already has a membership/i.test(registration.message)) {
                  onAlreadyRegistered?.();
                } else {
                  dispatch({ type: "select", person });
                  setError(registration.message);
                }
              });
              return;
            }
            const input: Record<string, string> = {};
            const parts = String(f.get("name") ?? "").trim().split(/\s+/).filter(Boolean);
            if (parts[0]) input.givenName = parts[0];
            if (parts[1]) input.fatherName = parts[1];
            if (parts.length > 2) input.grandfatherName = parts.slice(2).join(" ");
            for (const key of ["phone", "alternatePhone", "identityType", "identityValue"]) {
              const value = String(f.get(key) ?? "").trim();
              if (value) input[key] = value;
            }
            const parsed = PlatformValidation.CreatePersonSchema.safeParse(input);
            if (!parsed.success) {
              const nextErrors = validationFieldErrors(parsed.error.issues, {
                givenName: "person-givenName",
                fatherName: "person-fatherName",
                grandfatherName: "person-grandfatherName",
                phone: "person-phone",
                email: "person-email",
                identityType: "person-identityType",
                identityValue: "person-identityValue",
              });
              if (!Object.keys(nextErrors).length) {
                const message = validationMessage(parsed.error.issues);
                nextErrors["person-identityType"] = message;
                nextErrors["person-identityValue"] = message;
              }
              setErrors(nextErrors);
              return;
            }
            void run("person", parsed.data, (value) =>
              select(value as PersonIdentity),
            );
          }}
        >
          {onPersonSelected && <p className="ui-help">
            {t("Record their details, then establish the relationship.")}
          </p>}
          <Field required id="person-name" label={t("Full name")} error={errors["person-name"]}><Input name="name" required minLength={2} maxLength={200} disabled={busy} autoFocus /></Field>
          <Field required={!onPersonSelected} optional={!!onPersonSelected} id="person-phone" label={t("Phone")} error={errors["person-phone"]}>
            <Input name="phone" type="tel" required={!onPersonSelected} maxLength={64} defaultValue={state.phone} disabled={busy} placeholder="09xxxxxxxx" />
          </Field>
          <Field id="person-alternatePhone" label={t("Additional phone")} optional error={errors["person-alternatePhone"]}>
            <Input name="alternatePhone" type="tel" maxLength={64} disabled={busy} />
          </Field>
          {!onPersonSelected && (
            <Field id="person-role" label={t("Role")}>
              <Select name="role" defaultValue="Member" disabled={busy}>
                <option value="Member">{t("Member")}</option>
                <option value="Collector">{t("Collector")}</option>
                <option value="Secretary">{t("Secretary")}</option>
                <option value="Chairperson">{t("Chairperson")}</option>
              </Select>
            </Field>
          )}
          <div className="ui-form-grid">
            <Field id="person-identityType" label={t("Identifier type")} optional error={errors["person-identityType"]}>
              <Select name="identityType" defaultValue="" disabled={busy}>
                <option value="">{t("None")}</option>
                {EdirValidation.MemberIdentifierTypeSchema.options.map((type) => <option key={type} value={type}>{type}</option>)}
              </Select>
            </Field>
            <EvidenceUpload
              id="person-identityValue"
              tenantId={tenantId}
              label={t("ID photo")}
              hint={t("Upload a photo of the ID (JPEG, PNG or PDF).")}
              preview
              value={idPhoto}
              onChange={(fileId) => setIdPhoto(fileId)}
              disabled={busy}
            />
            <input type="hidden" name="identityValue" value={idPhoto ?? ""} />
          </div>
          {!onPersonSelected && <ProfilePhotoPicker id="person-profilePhoto" tenantId={tenantId} value={profilePhoto} onChange={setProfilePhoto} disabled={busy} />}
          <Field required id="person-joinDate" label={t("Joining date")} hint={registrationDateRange?.minimum ? t("The plan allows joining dates from {minimum} onward, including future dates.", { minimum: registrationDateRange.minimum }) : undefined} error={errors["person-joinDate"]}>
            <Input name="joinDate" type="date" required defaultValue={defaultJoinDate}
              min={registrationDateRange?.minimum ?? undefined}
              disabled={busy} />
          </Field>
          <div className="ui-dialog-footer">
            {onPersonSelected && <Button variant="ghost" disabled={busy} onClick={createOnly ? onClose : back}>
              {createOnly ? t("Cancel") : t("Back to search")}
            </Button>}
            <Button type="submit" disabled={busy}>
              {busy ? t("Creating member...") : t("Create & add member")}
            </Button>
          </div>
        </form>
      )}
      {state.step === "registration" && (state.person || state.resolvedUserId) && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setErrors({});
            const form = new FormData(e.currentTarget);
            const role = String(form.get("role") ?? "Member").toUpperCase();
            void run("register", {
              phone: state.phone,
              joinDate: String(form.get("joinDate") ?? ""),
              ...(role !== "MEMBER" ? { role } : {}),
              ...(profilePhoto ? { profilePhotoFileId: profilePhoto } : {}),
            }, (value) => onAdded?.(value as EdirContracts.Membership));
          }}
        >
          <div className="ui-selected-person">
            <div>
              <p className="ui-eyebrow">{t("Member")}</p>
              <strong>{state.person ? personName(state.person) : state.resolvedName ?? state.phone}</strong>
              {!state.person && (
                <p className="ui-help">
                  {state.phone} already has an account. Adding them keeps that one
                  account rather than making a second.
                </p>
              )}
            </div>
          </div>
          <dl className="ui-config-grid">
            <div><dt>{t("Member number")}</dt><dd>{t("Assigned automatically on registration")}</dd></div>
          </dl>
          <Field id="membership-role" label={t("Role")}>
            <Select name="role" defaultValue="Member" disabled={busy}>
              <option value="Member">{t("Member")}</option>
              <option value="Collector">{t("Collector")}</option>
              <option value="Secretary">{t("Secretary")}</option>
              <option value="Chairperson">{t("Chairperson")}</option>
            </Select>
          </Field>
          {hasExistingPhoto && state.resolvedUserId && !state.person
            ? <ExistingProfilePhoto id="membership-profilePhoto" tenantId={tenantId} product="EDIR" phone={state.phone} scopeId={workspace.workspaceId} name={state.resolvedName} />
            : <ProfilePhotoPicker id="membership-profilePhoto" tenantId={tenantId} value={profilePhoto} onChange={setProfilePhoto} disabled={busy} hint={t("JPEG, PNG or WebP, up to 3 MB. Used only if this person has no profile photo yet.")} />}
          <Field required id="membership-joinDate" label={t("Joining date")} hint={registrationDateRange?.minimum ? t("The plan allows joining dates from {minimum} onward, including future dates.", { minimum: registrationDateRange.minimum }) : undefined}>
            <Input name="joinDate" type="date" required defaultValue={defaultJoinDate}
              min={registrationDateRange?.minimum ?? undefined}
              disabled={busy} />
          </Field>
          <div className="ui-dialog-footer">
            <Button type="button" variant="secondary" disabled={busy} onClick={back}>{t("Back")}</Button>
            <Button type="submit" disabled={busy}>
              {busy ? t("Adding...") : t("Register membership")}
            </Button>
          </div>
        </form>
      )}
    </>
  );
  return onPersonSelected ? (
    <section aria-label={t("Find a related person")}>{content}</section>
  ) : (
    <Dialog
      title={title}
      description={workspace.name}
      busy={busy}
      onClose={onClose}
    >
      {content}
    </Dialog>
  );
}
