"use client";
import { useReducer, useRef, useState, type FormEvent } from "react";
import { Dialog } from "../../components/ui/dialog";
import { Button, Field, Input, Notice, EmptyState, Select } from "../../components/ui";
import { formErrors, validationFieldErrors, validationMessage } from "../../components/ui/forms";
import { formatDate } from "../../components/ui/format";
import { edirAction } from "./actions";
import { EdirValidation, PlatformValidation, SharedValidation } from "../../../../../packages/validation/src/index.js";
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
  onClose: () => void;
  onAdded?: (membership: EdirContracts.Membership) => void;
  onAlreadyRegistered?: () => void;
  onPersonSelected?: (person: PersonCandidate) => void;
  onBusyChange?: (busy: boolean) => void;
  createOnly?: boolean;
}) {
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
  const today = new Date().toISOString().slice(0, 10);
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
        setError(body?.message ?? "We couldn't check that number.");
        return;
      }
      if (body.alreadyEnrolled) {
        // Already a member here, so there is nothing to add. Changing what they
        // pay is a different action on their existing membership.
        setError(`This number is already ${body.enrolledLabel ?? "a member"} of this Edir.`);
        return;
      }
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
      setError("We couldn't check that number.");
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
      setError("We couldn't complete this action. Please try again.");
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
      ? onPersonSelected ? "Create a person" : "Add member"
      : state.step === "registration"
        ? "Register membership"
        : "Add member";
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
                  label="Find a person"
                  hint="Search names already recorded for your organization."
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
                  {busy ? "Searching..." : "Search"}
                </Button>
              </div>
            </form>
          )}
          {state.searched && !state.candidates.length && (
            <EmptyState title="No matching people">
              Try another name, or create a person if they are not yet recorded.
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
              More matches are available. Refine the name to narrow your search.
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
            label="Phone number"
            hint="One account per member, so this is checked first."
            error={errors["lookup-phone"]}
          >
            <Input name="phone" type="tel" required maxLength={64} disabled={busy} autoFocus />
          </Field>
          <div className="ui-dialog-footer">
            <Button disabled={busy}>{busy ? "Checking..." : "Next"}</Button>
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
              const parsed = EdirValidation.MemberRegistrationCreate.safeParse({
                name: [f.get("givenName"), f.get("fatherName"), f.get("grandfatherName")]
                  .map((part) => String(part ?? "").trim())
                  .filter(Boolean)
                  .join(" "),
                phone: f.get("phone"),
                identityType: f.get("identityType"),
                identityValue: f.get("identityValue"),
                role: f.get("memberRole"),
              });
              if (!parsed.success) {
                const nextErrors: Record<string, string> = {};
                for (const issue of parsed.error.issues) {
                  const key = issue.path[0];
                  if (typeof key === "string") {
                    const fieldId = key === "name" ? "person-givenName" : "person-" + key;
                    nextErrors[fieldId] ??= issue.message;
                  }
                }
                setErrors(nextErrors);
                return;
              }
              const joinDate = String(f.get("joinDate") ?? "");
              const parsedJoinDate = EdirValidation.MembershipCreate.shape.joinDate.safeParse(joinDate);
              if (!parsedJoinDate.success || !parsedJoinDate.data) {
                const dateMessage = parsedJoinDate.success
                  ? "Enter a valid joining date."
                  : parsedJoinDate.error.issues[0]?.message ?? "Enter a valid joining date.";
                setErrors({ "joining-date": dateMessage });
                return;
              }
              setErrors({});
              const { role, ...personInput } = parsed.data;
              void run("memberPerson", personInput, async (value) => {
                const person = value as PersonIdentity;
                const registration = await edirAction(tenantId, "register", workspace.workspaceId, {
                  userId: person.userId,
                  joinDate: parsedJoinDate.data,
                  role,
                });
                if (registration.ok) {
                  onAdded?.(registration.value as EdirContracts.Membership);
                } else if (/already has a membership/i.test(registration.message)) {
                  onAlreadyRegistered?.();
                } else {
                  dispatch({ type: "select", person, joinDate: parsedJoinDate.data });
                  setError(registration.message);
                }
              });
              return;
            }
            const input: Record<string, string> = {};
            for (const key of [
              "givenName",
              "fatherName",
              "grandfatherName",
              "phone",
              "email",
              "identityType",
              "identityValue",
            ]) {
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
            Record their details, then establish the relationship.
          </p>}
          <h3>Name</h3>
          <div className="ui-form-grid ui-form-grid--three">
            {[
              ["givenName", "Given name"],
              ["fatherName", "Father name"],
              ["grandfatherName", "Grandfather name"],
            ].map(([key, label]) => (
              <Field
                key={key}
                id={`person-${key}`}
                label={label}
              required={!onPersonSelected || key === "givenName"}
              optional={onPersonSelected && key !== "givenName"}
                error={errors[`person-${key}`]}
              >
                <Input
                  name={key}
                  required={!onPersonSelected || key === "givenName"}
                  maxLength={200}
                  minLength={2}
                  disabled={busy}
                  autoFocus={key === "givenName"}
                  autoComplete="off"
                />
              </Field>
            ))}
          </div>
          <h3>Contact</h3>
          <div className="ui-form-grid">
            <Field
              id="person-phone"
              label="Phone"
              required={!onPersonSelected}
              optional={!!onPersonSelected}
              error={errors["person-phone"]}
              className={onPersonSelected ? undefined : "ui-form-grid__full"}
            >
              <Input name="phone" type="tel" required={!onPersonSelected} maxLength={64}
                defaultValue={state.phone} disabled={busy} />
            </Field>
            {onPersonSelected && <Field
              id="person-email"
              label="Email"
              optional
              error={errors["person-email"]}
            >
              <Input
                name="email"
                type="email"
                maxLength={254}
                disabled={busy}
              />
            </Field>}
          </div>
          <h3>Identifier</h3>
          <div className="ui-form-grid">
            <Field
              id="person-identityType"
              label="Identifier type"
              required={!onPersonSelected}
              optional={!!onPersonSelected}
              error={errors["person-identityType"]}
            >
              {onPersonSelected ? <Input name="identityType" maxLength={100} disabled={busy} /> : <Select name="identityType" required defaultValue="" disabled={busy}>
                <option value="" disabled>Select identifier type</option>
                {EdirValidation.MemberIdentifierTypeSchema.options.map((type) => <option key={type} value={type}>{type}</option>)}
              </Select>}
            </Field>
            <Field
              id="person-identityValue"
              label="Identifier value"
              required={!onPersonSelected}
              optional={!!onPersonSelected}
              error={errors["person-identityValue"]}
            >
              <Input name="identityValue" required={!onPersonSelected} minLength={1} maxLength={200} disabled={busy} />
            </Field>
          </div>
          {!onPersonSelected && (
            <>
              <h3>Membership</h3>
              <div className="ui-form-grid">
                <Field id="member-role" label="Member role" required className="ui-form-grid__full">
                  <Select name="memberRole" defaultValue="MEMBER" disabled={busy}>
                    <option value="SECRETARY">Secretary</option>
                    <option value="COLLECTOR">Collector</option>
                    <option value="CHAIRPERSON">Chairperson</option>
                    <option value="MEMBER">Member</option>
                  </Select>
                </Field>
                <Field
                  id="joining-date"
                  label="Joining date"
                  required
                  error={errors["joining-date"]}
                  hint="Choose today or an earlier date on or after the active EDIR registration date."
                  className="ui-form-grid__full"
                >
                  <Input
                    name="joinDate"
                    type="date"
                    required
                    max={today}
                    min={workspace.rule?.effectiveFrom.slice(0, 10)}
                    defaultValue={today}
                    disabled={busy}
                  />
                </Field>
              </div>
            </>
          )}
          <div className="ui-dialog-footer">
            {onPersonSelected && <Button variant="ghost" disabled={busy} onClick={createOnly ? onClose : back}>
              {createOnly ? "Cancel" : "Back to search"}
            </Button>}
            <Button type="submit" disabled={busy}>
              {busy ? "Creating member..." : "Create & add member"}
            </Button>
          </div>
        </form>
      )}
      {state.step === "registration" && (state.person || state.resolvedUserId) && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = EdirValidation.MembershipCreate.safeParse({
              userId: state.person?.userId ?? state.resolvedUserId!,
              joinDate: state.joinDate,
              role: state.role,
            });
            if (!parsed.success) {
              setError(validationMessage(parsed.error.issues));
              return;
            }
            void run("register", parsed.data, (value) => onAdded?.(value as EdirContracts.Membership));
          }}
        >
          <div className="ui-selected-person">
            <div>
              <p className="ui-eyebrow">Member</p>
              {/* A member resolved by number may belong to another organization,
                  whose record this one cannot read, so the number stands for them. */}
              <strong>{state.person ? personName(state.person) : state.resolvedName || state.phone}</strong>
              {!state.person && (
                <p className="ui-help">This number already has an account; adding them links it.</p>
              )}
            </div>
          </div>
          <dl className="ui-config-grid">
            <div><dt>Joining date</dt><dd>{formatDate(state.joinDate)}</dd></div>
            <div><dt>Member number</dt><dd>Assigned automatically on registration</dd></div>
          </dl>
          <Field id="register-member-role" label="Member role" required>
            <Select value={state.role} disabled={busy} onChange={(event) => dispatch({ type: "role", role: event.target.value as typeof state.role })}>
              <option value="SECRETARY">Secretary</option>
              <option value="COLLECTOR">Collector</option>
              <option value="CHAIRPERSON">Chairperson</option>
              <option value="MEMBER">Member</option>
            </Select>
          </Field>
          <p className="ui-help">Secretary, Collector, and Chairperson receive EDIR administrator access.</p>
          <div className="ui-dialog-footer">
            <Button type="submit" disabled={busy}>
              {busy ? "Adding..." : "Retry registration"}
            </Button>
          </div>
        </form>
      )}
    </>
  );
  return onPersonSelected ? (
    <section aria-label="Find a related person">{content}</section>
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
