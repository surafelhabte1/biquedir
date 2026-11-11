"use client";
import { useReducer, useRef, useState, type FormEvent } from "react";
import { Dialog } from "../../components/ui/dialog";
import { Button, Field, Input, Notice, EmptyState, Select } from "../../components/ui";
import { formErrors } from "../../components/ui/forms";
import { formatDate } from "../../components/ui/format";
import { edirAction } from "./actions";
import { EdirValidation } from "../../../../../packages/validation/src/index.js";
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
    const phone = String(new FormData(form).get("phone") ?? "").trim();
    if (phone.length < 5) {
      setErrors({ "lookup-phone": "Enter the member's phone number." });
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
          body: JSON.stringify({ phone, scopeId: workspace.workspaceId }),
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
          .filter(Boolean).join(" ") || null,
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
                if (f)
                  void run(
                    "lookup",
                    { name: String(f.get("name")).trim(), limit: 20 },
                    (value) => {
                      const v = value as PersonLookupResult;
                      dispatch({
                        type: "searchResults",
                        candidates: v.candidates,
                        hasMore: v.hasMore,
                      });
                    },
                  );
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
                  {busy ? "Searching…" : "Search"}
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
                // Registering records today; a joining date is only for members
                // carried over from an existing register.
                const registration = await edirAction(tenantId, "register", workspace.workspaceId, {
                  userId: person.userId,
                  ...(role && role !== "Member" ? { role } : {}),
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
            // One written name, split the way an account stores it.
            const parts = String(f.get("name") ?? "").trim().split(/\s+/).filter(Boolean);
            if (parts[0]) input.givenName = parts[0];
            if (parts[1]) input.fatherName = parts[1];
            if (parts.length > 2) input.grandfatherName = parts.slice(2).join(" ");
            for (const key of ["phone", "alternatePhone", "identityType", "identityValue"]) {
              const value = String(f.get(key) ?? "").trim();
              if (value) input[key] = value;
            }
            if (!!input.identityType !== !!input.identityValue) {
              setErrors({
                "person-identityType":
                  "Enter both identifier type and value, or leave both blank.",
                "person-identityValue":
                  "Enter both identifier type and value, or leave both blank.",
              });
              return;
            }
            void run("person", input, (value) =>
              select(value as PersonIdentity),
            );
          }}
        >
          {onPersonSelected && <p className="ui-help">
            Record their details, then establish the relationship.
          </p>}
          <Field required id="person-name" label="Full name" error={errors["person-name"]}>
            <Input
              name="name"
              placeholder="Dawit Bekele Tadesse"
              required
              minLength={2}
              maxLength={200}
              disabled={busy}
              autoFocus
              autoComplete="off"
            />
          </Field>
          <Field
            id="person-phone"
            label="Phone number"
            required={!onPersonSelected}
            optional={!!onPersonSelected}
            error={errors["person-phone"]}
          >
            <Input name="phone" type="tel" placeholder="+251911223344"
              required={!onPersonSelected} maxLength={64}
              defaultValue={state.phone} disabled={busy} />
          </Field>
          <Field id="person-alternatePhone" label="Additional phone number" optional
            error={errors["person-alternatePhone"]}>
            <Input name="alternatePhone" type="tel" maxLength={64} disabled={busy} />
          </Field>
          {!onPersonSelected && (
            <Field id="person-role" label="Role">
              <Select name="role" defaultValue="Member" disabled={busy}>
                <option value="Member">Member</option>
                <option value="Collector">Collector</option>
                <option value="Secretary">Secretary</option>
                <option value="Chairperson">Chairperson</option>
              </Select>
            </Field>
          )}
          <div className="ui-form-grid">
            <Field id="person-identityType" label="Identifier type" optional
              error={errors["person-identityType"]}>
              <Select name="identityType" defaultValue="" disabled={busy}>
                <option value="">None</option>
                {EdirValidation.MemberIdentifierTypeSchema.options.map((type) => <option key={type} value={type}>{type}</option>)}
              </Select>
            </Field>
            <Field id="person-identityValue" label="Identifier value" optional
              error={errors["person-identityValue"]}>
              <Input name="identityValue" minLength={1} maxLength={200} disabled={busy} />
            </Field>
          </div>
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
            setErrors({});
            void run("register", {
              userId: state.person?.userId ?? state.resolvedUserId!,
            }, (value) => onAdded?.(value as EdirContracts.Membership));
          }}
        >
          <div className="ui-selected-person">
            <div>
              <p className="ui-eyebrow">Member</p>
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
            <div><dt>Member number</dt><dd>Assigned automatically on registration</dd></div>
            <div><dt>Joining date</dt><dd>Today</dd></div>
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
            <Button type="button" variant="secondary" disabled={busy} onClick={back}>Back</Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Adding..." : "Register membership"}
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
