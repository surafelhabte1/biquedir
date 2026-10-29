"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Button,
  Field,
  Input,
  Select,
  Notice,
  EmptyState,
  LoadingState,
  DataTable,
  StatusBadge,
} from "../../components/ui";
import { formErrors } from "../../components/ui/forms";
import { formatDate } from "../../components/ui/format";
import { edirAction } from "./actions";
import { MemberDialog } from "./member-dialog";
import { personName } from "./workflow-state";
import type {
  EdirContracts,
  PersonCandidate,
} from "../../../../../packages/contracts/src/index.ts";
const types = {
  SPOUSE: "Spouse",
  CHILD: "Child",
  FATHER: "Father",
  MOTHER: "Mother",
};
const label = (type: string) => types[type as keyof typeof types] ?? type;
export function FamilyPanel({
  tenantId,
  workspace,
  membership,
  actions,
  onBusyChange,
}: {
  tenantId: string;
  workspace: EdirContracts.Workspace;
  membership: EdirContracts.Membership;
  actions: EdirContracts.AvailableActions;
  onBusyChange: (busy: boolean) => void;
}) {
  const [mode, setMode] = useState<
    "list" | "pick" | "create" | "detail" | "end"
  >("list");
  const [page, setPage] = useState<EdirContracts.FamilyPage | null>(null),
    [detail, setDetail] = useState<EdirContracts.FamilyDetail | null>(null);
  const [person, setPerson] = useState<PersonCandidate | null>(null),
    [cursor, setCursor] = useState<string | undefined>();
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(actions.readFamily);
  const [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [errors, setErrors] = useState<Record<string, string>>({});
  const [revision, setRevision] = useState(0);
  const lock = useRef(false),
    today = new Date().toISOString().slice(0, 10);
  useEffect(() => {
    let current = true;
    if (!actions.readFamily) return;
    setLoading(true);
    setPage(null);
    void edirAction(tenantId, "family", workspace.workspaceId, {
      membershipId: membership.membershipId,
      after: cursor,
    })
      .then((result) => {
        if (!current) return;
        if (result.ok) setPage(result.value as EdirContracts.FamilyPage);
        else setError(result.message);
      })
      .catch(() => {
        if (current) setError("Family records are unavailable. Please retry.");
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [
    tenantId,
    workspace.workspaceId,
    membership.membershipId,
    actions.readFamily,
    cursor,
    revision,
  ]);
  function back() {
    setMode("list");
    setError("");
    setErrors({});
  }
  function validate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const invalid = formErrors(e.currentTarget);
    setErrors(invalid);
    return Object.keys(invalid).length ? null : new FormData(e.currentTarget);
  }
  async function run(
    operation: "familyDetail" | "familyCreate" | "familyEnd",
    relationshipId?: string,
    body?: unknown,
  ) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    onBusyChange(true);
    setError("");
    try {
      const result = await edirAction(
        tenantId,
        operation,
        workspace.workspaceId,
        { membershipId: membership.membershipId, relationshipId, body },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (operation === "familyDetail") {
        setDetail(result.value as EdirContracts.FamilyDetail);
        setMode("detail");
      } else {
        setSuccess(
          operation === "familyEnd"
            ? "Relationship ended. Its history is preserved."
            : "Relationship recorded.",
        );
        setCursor(undefined);
        setRevision((value) => value + 1);
        setMode("list");
        setPerson(null);
        setDetail(null);
      }
    } catch {
      setError("We couldn't complete this action. Please retry.");
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }
  return (
    <section aria-label="Family">
      <h3>Family / Related persons</h3>
      <p className="ui-help">
        Relationships are recorded from {personName(membership.person)}'s
        perspective. They do not establish benefit eligibility or membership for
        the related person.
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      {success && (
        <Notice tone="success" onDismiss={() => setSuccess("")}>
          {success}
        </Notice>
      )}
      {mode === "list" && (
        <>
          {actions.manageFamily &&
            membership.status === "ACTIVE" &&
            workspace.status === "ACTIVE" &&
            (actions.findPerson || actions.createPerson) && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setSuccess("");
                  setError("");
                  setMode("pick");
                }}
              >
                Add relationship
              </Button>
            )}
          {!actions.readFamily ? (
            <Notice>
              Family read access is required to view this register.
            </Notice>
          ) : loading ? (
            <LoadingState label="Loading family..." />
          ) : page ? (
            <>
              {!page.relationships.length ? (
                <EmptyState title="No family relationships recorded">
                  Add a related person when you have authority to manage family
                  records.
                </EmptyState>
              ) : (
                <DataTable caption="Family relationships">
                  <thead>
                    <tr>
                      <th>Related person</th>
                      <th>Relationship</th>
                      <th>Effective from</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.relationships.map((row) => (
                      <tr key={row.relationshipId}>
                        <td>{personName(row.person)}</td>
                        <td>{label(row.relationshipType)}</td>
                        <td>{formatDate(row.effectiveFrom)}</td>
                        <td>
                          <StatusBadge status={row.status} />
                        </td>
                        <td>
                          <Button
                            variant="ghost"
                            disabled={busy}
                            onClick={() =>
                              void run("familyDetail", row.relationshipId)
                            }
                          >
                            View relationship
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              )}
              <div className="ui-dialog-footer">
                {cursor && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setCursor(undefined)}
                  >
                    First page
                  </Button>
                )}
                {page.hasMore && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setCursor(page.nextCursor ?? undefined)}
                  >
                    Next page
                  </Button>
                )}
              </div>
            </>
          ) : (
            <Button
              variant="secondary"
              onClick={() => {
                setError("");
                setRevision((value) => value + 1);
              }}
            >
              Retry family
            </Button>
          )}
        </>
      )}
      {mode === "pick" && (
        <>
          <Button variant="ghost" onClick={back} disabled={busy}>
            Back to family
          </Button>
          <MemberDialog
            tenantId={tenantId}
            workspace={workspace}
            actions={actions}
            onClose={back}
            onBusyChange={(value) => {
              setBusy(value);
              onBusyChange(value);
            }}
            onPersonSelected={(selected) => {
              setPerson(selected);
              setErrors({});
              setMode("create");
            }}
          />
        </>
      )}
      {mode === "create" && person && (
        <form
          noValidate
          onSubmit={(e) => {
            const f = validate(e);
            if (f)
              void run("familyCreate", undefined, {
                relatedPersonId: person.personId,
                relationshipType: f.get("relationshipType"),
                effectiveFrom: f.get("effectiveFrom"),
              });
          }}
        >
          <p>
            <strong>{personName(person)}</strong> is the related person.
          </p>
          <Field id="family-type" label="Relationship">
            <Select name="relationshipType" disabled={busy}>
              {Object.entries(types).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="family-from"
            label="Effective from"
            error={errors["family-from"]}
          >
            <Input
              name="effectiveFrom"
              type="date"
              required
              max={today}
              defaultValue={today}
              disabled={busy}
            />
          </Field>
          <div className="ui-dialog-footer">
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => setMode("pick")}
            >
              Choose another person
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving..." : "Save relationship"}
            </Button>
          </div>
        </form>
      )}
      {(mode === "detail" || mode === "end") && detail && (
        <>
          <h4>
            {personName(detail.person)} — {label(detail.relationshipType)}
          </h4>
          <dl className="ui-config-grid">
            <div>
              <dt>Effective from</dt>
              <dd>{formatDate(detail.effectiveFrom)}</dd>
            </div>
            <div>
              <dt>Effective to</dt>
              <dd>
                {detail.effectiveTo
                  ? formatDate(detail.effectiveTo)
                  : "Current"}
              </dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <StatusBadge status={detail.status} />
              </dd>
            </div>
          </dl>
          <h4>History</h4>
          <ul>
            {detail.history.map((h, index) => (
              <li key={index}>
                {h.status === "ACTIVE" ? "Established" : "Ended"}:{" "}
                {formatDate(h.effectiveFrom)}
                {h.effectiveTo && ` – ${formatDate(h.effectiveTo)}`} · Recorded{" "}
                {formatDate(h.recordedAt)}
              </li>
            ))}
          </ul>
          {mode === "end" ? (
            <form
              noValidate
              onSubmit={(e) => {
                const f = validate(e);
                if (f)
                  void run("familyEnd", detail.relationshipId, {
                    effectiveTo: f.get("effectiveTo"),
                  });
              }}
            >
              <p className="ui-help">
                Ending preserves this relationship and its history. The end date
                includes that day.
              </p>
              <Field
                id="family-to"
                label="Effective to"
                error={errors["family-to"]}
              >
                <Input
                  name="effectiveTo"
                  type="date"
                  required
                  min={detail.effectiveFrom}
                  max={today}
                  defaultValue={today}
                  disabled={busy}
                />
              </Field>
              <div className="ui-dialog-footer">
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setMode("detail")}
                >
                  Back to relationship
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "Ending..." : "Confirm end relationship"}
                </Button>
              </div>
            </form>
          ) : (
            <div className="ui-dialog-footer">
              <Button variant="ghost" disabled={busy} onClick={back}>
                Back to family
              </Button>
              {actions.manageFamily && detail.status === "ACTIVE" && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setErrors({});
                    setMode("end");
                  }}
                >
                  End relationship
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
