"use client";
import { useReducer, useRef, useState, type FormEvent } from "react";
import { Dialog } from "../../components/ui/dialog";
import { Button, Field, Input, Notice, EmptyState } from "../../components/ui";
import { formErrors } from "../../components/ui/forms";
import { edirAction } from "./actions";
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
  onPersonSelected,
  onBusyChange,
}: {
  tenantId: string;
  workspace: EdirContracts.Workspace;
  actions: EdirContracts.AvailableActions;
  onClose: () => void;
  onAdded?: (membership: EdirContracts.Membership) => void;
  onPersonSelected?: (person: PersonCandidate) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [state, dispatch] = useReducer(memberWorkflow, initialMemberWorkflow);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const today = new Date().toISOString().slice(0, 10);
  async function run(
    operation: Operation,
    body: unknown,
    complete: (value: unknown) => void,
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
      if (result.ok) complete(result.value);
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
      ? "Create a person"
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
                <Field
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
                  <li key={candidate.personId}>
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
      {state.step === "create" && (
        <form
          noValidate
          onSubmit={(e) => {
            const f = validated(e);
            if (!f) return;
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
          <p className="ui-help">
            {onPersonSelected
              ? "Record their details, then establish the relationship."
              : "Record their details, then complete membership registration."}
          </p>
          <h3>Name</h3>
          <div className="ui-form-grid">
            {[
              ["givenName", "Given name"],
              ["fatherName", "Father name"],
              ["grandfatherName", "Grandfather name"],
            ].map(([key, label]) => (
              <Field
                key={key}
                id={`person-${key}`}
                label={label}
                optional={key !== "givenName"}
                error={errors[`person-${key}`]}
              >
                <Input
                  name={key}
                  required={key === "givenName"}
                  maxLength={200}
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
              optional
              error={errors["person-phone"]}
            >
              <Input name="phone" type="tel" maxLength={64} disabled={busy} />
            </Field>
            <Field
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
            </Field>
          </div>
          <h3>
            Identifier <span className="ui-optional">Optional</span>
          </h3>
          <div className="ui-form-grid">
            <Field
              id="person-identityType"
              label="Identifier type"
              optional
              error={errors["person-identityType"]}
            >
              <Input name="identityType" maxLength={100} disabled={busy} />
            </Field>
            <Field
              id="person-identityValue"
              label="Identifier value"
              optional
              error={errors["person-identityValue"]}
            >
              <Input name="identityValue" maxLength={200} disabled={busy} />
            </Field>
          </div>
          <div className="ui-dialog-footer">
            <Button variant="ghost" disabled={busy} onClick={back}>
              Back to search
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create & continue"}
            </Button>
          </div>
        </form>
      )}
      {state.step === "registration" && state.person && (
        <form
          noValidate
          onSubmit={(e) => {
            const f = validated(e);
            if (f)
              void run(
                "register",
                {
                  personId: state.person!.personId,
                  joinDate: f.get("joinDate"),
                },
                (value) => onAdded?.(value as EdirContracts.Membership),
              );
          }}
        >
          <div className="ui-selected-person">
            <div>
              <p className="ui-eyebrow">Selected person</p>
              <strong>{personName(state.person)}</strong>
            </div>
            <Button variant="ghost" disabled={busy} onClick={back}>
              Change
            </Button>
          </div>
          <p className="ui-help">
            BIQUEDIR assigns the next member number in this Edir when
            registration succeeds.
          </p>
          <Field
            id="joining-date"
            label="Joining date"
            error={errors["joining-date"]}
          >
            <Input
              name="joinDate"
              type="date"
              required
              max={today}
              min={workspace.rule?.effectiveFrom.slice(0, 10)}
              defaultValue={today}
              disabled={busy}
              autoFocus
            />
          </Field>
          <div className="ui-dialog-footer">
            <Button type="submit" disabled={busy}>
              {busy ? "Adding…" : "Add member"}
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
