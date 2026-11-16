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
  Pagination,
} from "../../components/ui";
import { formErrors, validationFieldErrors, validationMessage } from "../../components/ui/forms";
import { formatDate } from "../../components/ui/format";
import { EdirValidation } from "../../../../../packages/validation/src/index.js";
import { edirAction } from "./actions";
import { personName } from "./workflow-state";
import type {
  EdirContracts,
  PersonCandidate,
} from "../../../../../packages/contracts/src/index.ts";
type FamilyDraft = {
  key: string;
  name: string;
  relationshipType: string;
  effectiveFrom: string;
  error: string;
};
type CustomSupportType = { id: string; name: string; amount: string };
const types = {
  HEAD_OF_HOUSEHOLD: "Head of the household",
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
  focusRequestId,
  onBusyChange,
  onFamilyCountChange,
}: {
  tenantId: string;
  workspace: EdirContracts.Workspace;
  membership: EdirContracts.Membership;
  actions: EdirContracts.AvailableActions;
  focusRequestId?: string;
  onBusyChange: (busy: boolean) => void;
  onFamilyCountChange: (count: number) => void;
}) {
  const [mode, setMode] = useState<"list" | "batch" | "create" | "detail" | "end">("list");
  const [page, setPage] = useState<EdirContracts.FamilyPage | null>(null),
    [detail, setDetail] = useState<EdirContracts.FamilyDetail | null>(null);
  const [requests, setRequests] = useState<EdirContracts.FamilyRelationshipRequestPage | null>(null);
  const [person, setPerson] = useState<PersonCandidate | null>(null),
    [cursor, setCursor] = useState<string | undefined>();
  const [drafts, setDrafts] = useState<FamilyDraft[]>([]);
  const [customSupportTypes, setCustomSupportTypes] = useState<CustomSupportType[]>([]);
  const [headLifeStatus, setHeadLifeStatus] = useState(membership.headLifeStatus);
  const [familyTablePage, setFamilyTablePage] = useState(1);
  const [familyPageSize, setFamilyPageSize] = useState(10);
  const [relationshipType, setRelationshipType] = useState("SPOUSE");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveFromMin, setEffectiveFromMin] = useState<string | undefined>();
  const [continuing, setContinuing] = useState(false);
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
    void edirAction(tenantId, "financialAmountSettings", workspace.workspaceId, undefined)
      .then((result) => {
        if (current && result.ok) {
          const settings = result.value as { customSupportAmounts?: CustomSupportType[] };
          setCustomSupportTypes(settings.customSupportAmounts ?? []);
        }
      })
      .catch(() => { if (current) setCustomSupportTypes([]); });
    return () => { current = false; };
  }, [tenantId, workspace.workspaceId]);
  useEffect(() => {
    setHeadLifeStatus(membership.headLifeStatus);
  }, [membership.membershipId, membership.headLifeStatus]);
  const relationshipLabel = (type: string) => {
    if (type.startsWith("CUSTOM_SUPPORT:")) {
      const custom = customSupportTypes.find((item) => item.id === type.slice("CUSTOM_SUPPORT:".length));
      return custom?.name ?? "Custom relationship";
    }
    return label(type);
  };
  useEffect(() => {
    let current = true;
    if (!actions.readFamily) return;
    setLoading(true);
    setPage(null);
    void Promise.all([
      edirAction(tenantId, "family", workspace.workspaceId, {
        membershipId: membership.membershipId,
        after: cursor,
      }),
      edirAction(tenantId, "familyRequests", workspace.workspaceId, { membershipId: membership.membershipId }),
    ])
      .then(([result, requestResult]) => {
        if (!current) return;
        if (result.ok) {
          const familyPage = result.value as EdirContracts.FamilyPage;
          setPage(familyPage);
          const count = Number.isInteger(familyPage.totalFamilyMembers)
            ? familyPage.totalFamilyMembers
            : new Set(
                familyPage.relationships
                  .filter((relationship) => relationship.status === "ACTIVE" || relationship.status === "SUSPENDED")
                  .map((relationship) => relationship.relatedUserId),
              ).size + 1;
          onFamilyCountChange(count);
        }
        else setError(result.message);
        if (requestResult.ok) setRequests(requestResult.value as EdirContracts.FamilyRelationshipRequestPage);
        else setError(requestResult.message);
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
    onFamilyCountChange,
    cursor,
    revision,
  ]);
  useEffect(() => {
    if (!focusRequestId || !requests?.requests.some((request) => request.requestId === focusRequestId && request.status === "PENDING")) return;
    const frame = window.requestAnimationFrame(() => document.querySelector(`[data-family-request-id="${CSS.escape(focusRequestId)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    return () => window.cancelAnimationFrame(frame);
  }, [focusRequestId, requests]);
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
    operation: "familyDetail" | "familyCreate" | "familyStatus" | "householdHeadStatus" | "familyEnd" | "familyRequestDecision",
    relationshipId?: string,
    body?: unknown,
    detailMode: "detail" | "end" = "detail",
  ) {
    if (lock.current) return;
    if (operation === "familyStatus" || operation === "householdHeadStatus") {
      const parsed = EdirValidation.FamilyStatus.safeParse(body);
      if (!parsed.success) { setError(validationMessage(parsed.error.issues)); return; }
      body = parsed.data;
    } else if (operation === "familyRequestDecision") {
      const parsed = EdirValidation.FamilyRelationshipRequestDecision.safeParse(body);
      if (!parsed.success) { setError(validationMessage(parsed.error.issues)); return; }
      body = parsed.data;
    }
    lock.current = true;
    setBusy(true);
    onBusyChange(true);
    setError("");
    try {
      const result = await edirAction(
        tenantId,
        operation,
        workspace.workspaceId,
        { membershipId: membership.membershipId, ...(operation === "familyRequestDecision" ? { requestId: relationshipId } : { relationshipId }), body },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (operation === "familyDetail") {
        setDetail(result.value as EdirContracts.FamilyDetail);
        setMode(detailMode);
      } else if (operation === "familyStatus" || operation === "householdHeadStatus") {
        const status = (body as { status: string }).status;
        if (operation === "householdHeadStatus") setHeadLifeStatus(status as "ALIVE" | "DECEASED");
        setSuccess(operation === "householdHeadStatus"
          ? `Head of the household marked ${status.toLowerCase()}.`
          : `Family member marked ${status.toLowerCase()}.`);
        setRevision((value) => value + 1);
      } else if (operation === "familyRequestDecision") {
        const decision = (body as { decision: "APPROVED" | "REJECTED" }).decision;
        setSuccess(decision === "APPROVED" ? "Family request approved and added to the member's register." : "Family request rejected.");
        setRevision((value) => value + 1);
      } else {
        setSuccess(
          operation === "familyEnd"
            ? "Relationship removed from the current register. Its history is preserved."
            : continuing
              ? "Relationship continued in a new period. The previous record remains in history."
              : "Relationship recorded.",
        );
        setCursor(undefined);
        setRevision((value) => value + 1);
        setMode("list");
        setPerson(null);
        setDetail(null);
        setContinuing(false);
        setFamilyTablePage(1);
      }
    } catch {
      setError("We couldn't complete this action. Please retry.");
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }
  const relationships = page?.relationships ?? [];
  const headOfHousehold: EdirContracts.FamilyRelationship & { isHeadOfHousehold: boolean } = {
    relationshipId: "head-of-household",
    membershipId: membership.membershipId,
    relatedUserId: membership.userId,
    relationshipType: "HEAD_OF_HOUSEHOLD",
    effectiveFrom: membership.joinDate,
    effectiveTo: null,
    status: "ACTIVE",
    lifeStatus: headLifeStatus,
    person: membership.person,
    isHeadOfHousehold: true,
  };
  const displayRelationships = cursor
    ? relationships.map((relationship) => ({ ...relationship, isHeadOfHousehold: false }))
    : [headOfHousehold, ...relationships.map((relationship) => ({ ...relationship, isHeadOfHousehold: false }))];
  const visibleRelationships = displayRelationships.slice(
    (familyTablePage - 1) * familyPageSize,
    familyTablePage * familyPageSize,
  );
  function newDraft(): FamilyDraft {
    return {
      key: crypto.randomUUID(),
      name: "",
      relationshipType: "SPOUSE",
      effectiveFrom: today,
      error: "",
    };
  }
  function updateDraft(key: string, update: Partial<FamilyDraft>) {
    setDrafts((current) => current.map((draft) => draft.key === key ? { ...draft, ...update } : draft));
  }
  async function saveDrafts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !drafts.length) return;
    const results = new Map(drafts.map((draft) => [draft.key, EdirValidation.FamilyCreate.safeParse({
      relatedPersonName: draft.name.trim(),
      relationshipType: draft.relationshipType,
      effectiveFrom: draft.effectiveFrom,
    })]));
    if (drafts.some((draft) => !results.get(draft.key)!.success)) {
      setDrafts((current) => current.map((draft) => {
        const result = results.get(draft.key)!;
        return result.success ? { ...draft, error: "" } : { ...draft, error: validationMessage(result.error.issues) };
      }));
      return;
    }
    lock.current = true;
    setBusy(true);
    onBusyChange(true);
    setError("");
    const completed = new Set<string>();
    let failures = 0;
    try {
      for (const draft of drafts) {
        const parsed = results.get(draft.key);
        if (!parsed?.success) continue;
        const result = await edirAction(tenantId, "familyCreate", workspace.workspaceId, {
          membershipId: membership.membershipId,
          body: parsed.data,
        });
        if (result.ok) completed.add(draft.key);
        else {
          failures += 1;
          updateDraft(draft.key, { error: result.message });
        }
      }
      if (completed.size) {
        setDrafts((current) => current.filter((draft) => !completed.has(draft.key)));
        setRevision((value) => value + 1);
        setCursor(undefined);
        setFamilyTablePage(1);
        setSuccess(`${completed.size} family relationship${completed.size === 1 ? "" : "s"} recorded.`);
      }
      if (failures === 0) {
        setMode("list");
        setDrafts([]);
      }
    } catch {
      setError("We couldn't save the family relationships. Retry the rows that remain in the form.");
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }
  function nextDate(value: string) {
    const day = new Date(`${value}T00:00:00.000Z`);
    day.setUTCDate(day.getUTCDate() + 1);
    return day.toISOString().slice(0, 10);
  }
  return (
    <section className="ui-family-panel" aria-label="Family">
      <h3>Family / Related persons</h3>
      {error && <Notice tone="error">{error}</Notice>}
      {success && (
        <Notice tone="success" onDismiss={() => setSuccess("")}>
          {success}
        </Notice>
      )}
      {(mode === "list" || mode === "batch") && (
        <>
          {requests?.requests.some((request) => request.status === "PENDING") && (
            <section className="ui-family-requests" aria-label="Member family requests">
              <h4>Member-submitted requests</h4>
              <DataTable caption="Pending family relationship requests">
                <thead><tr><th>Name</th><th>Relationship</th><th>Effective from</th><th>Submitted</th><th>Review</th></tr></thead>
                <tbody>{requests.requests.filter((request) => request.status === "PENDING").map((request) => (
                  <tr key={request.requestId} data-family-request-id={request.requestId} className={request.requestId === focusRequestId ? "ui-family-request-focused" : undefined}>
                    <td>{request.relatedPersonName}</td>
                    <td>{relationshipLabel(request.relationshipType)}</td>
                    <td>{formatDate(request.effectiveFrom)}</td>
                    <td>{formatDate(request.submittedAt)}</td>
                    <td><div className="ui-actions">
                      {actions.manageFamily && actions.createPerson && <Button type="button" disabled={busy} onClick={() => void run("familyRequestDecision", request.requestId, { decision: "APPROVED" })}>Approve</Button>}
                      {actions.manageFamily && <Button type="button" variant="ghost" disabled={busy} onClick={() => void run("familyRequestDecision", request.requestId, { decision: "REJECTED" })}>Reject</Button>}
                    </div></td>
                  </tr>
                ))}</tbody>
              </DataTable>
            </section>
          )}
          {mode === "list" && actions.manageFamily && actions.createPerson &&
            membership.status === "ACTIVE" &&
            workspace.status === "ACTIVE" &&
            (
              <div className="ui-family-add-trigger">
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setSuccess("");
                    setError("");
                    setPerson(null);
                    setDrafts([newDraft()]);
                    setMode("batch");
                  }}
                >
                  Add family relationship
                </Button>
              </div>
            )}
          {mode === "batch" && (
            <form className="ui-family-entry" noValidate onSubmit={saveDrafts}>
              <DataTable caption="New family relationships">
                <thead><tr><th>Name</th><th>Relationship</th><th>Effective from</th></tr></thead>
                <tbody>
                  {drafts.map((draft, index) => (
                    <tr key={draft.key}>
                      <td data-label="Person">
                        <div className="ui-field">
                          <Input
                            aria-label="Family member name"
                            aria-invalid={Boolean(draft.error)}
                            value={draft.name}
                            onChange={(event) => {
                              const name = event.target.value;
                              updateDraft(draft.key, { name, error: "" });
                            }}
                            placeholder="Enter a person's name"
                            maxLength={200}
                            disabled={busy}
                          />
                          {draft.error && <p className="ui-field-error" role="alert">{draft.error}</p>}
                        </div>
                      </td>
                      <td data-label="Relationship">
                        <Select aria-label={`Relationship type for row ${index + 1}`} value={draft.relationshipType} onChange={(event) => updateDraft(draft.key, { relationshipType: event.target.value })} disabled={busy}>
                          {Object.entries(types).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                          {customSupportTypes.map((item) => <option key={item.id} value={`CUSTOM_SUPPORT:${item.id}`}>{item.name}</option>)}
                        </Select>
                      </td>
                      <td data-label="Effective from"><Input aria-label={`Effective date for row ${index + 1}`} type="date" required max={today} value={draft.effectiveFrom} onChange={(event) => updateDraft(draft.key, { effectiveFrom: event.target.value })} disabled={busy} /></td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <div className="ui-family-entry-add">
                <Button type="button" variant="secondary" disabled={busy} onClick={() => setDrafts((current) => [...current, newDraft()])}>
                  <span aria-hidden="true">+</span> Add another family member
                </Button>
              </div>
              <div className="ui-dialog-footer">
                <Button type="button" variant="ghost" disabled={busy} onClick={() => { setDrafts([]); setMode("list"); }}>Cancel</Button>
                <Button type="submit" disabled={busy || !drafts.length}>{busy ? "Saving..." : drafts.length === 1 ? "Save relationship" : "Save relationships"}</Button>
              </div>
            </form>
          )}
          {!actions.readFamily ? (
            <Notice>
              Family read access is required to view this register.
            </Notice>
          ) : loading ? (
            <LoadingState label="Loading family..." />
          ) : page ? (
            <>
              {displayRelationships.length > 0 && (
                <>
                <DataTable caption="Family / related persons">
                  <thead>
                    <tr>
                      <th>Related person</th>
                      <th>Relationship</th>
                      <th>Recorded period</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRelationships.map((row) => (
                      <tr
                        key={row.relationshipId}
                        className={row.isHeadOfHousehold ? undefined : "ui-family-row"}
                        tabIndex={row.isHeadOfHousehold ? undefined : 0}
                        role={row.isHeadOfHousehold ? undefined : "button"}
                        aria-label={row.isHeadOfHousehold ? undefined : `View ${personName(row.person)} relationship details`}
                        onClick={row.isHeadOfHousehold ? undefined : () => void run("familyDetail", row.relationshipId)}
                        onKeyDown={(event) => {
                          if (row.isHeadOfHousehold) return;
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            void run("familyDetail", row.relationshipId);
                          }
                        }}
                      >
                        <td data-label="Related person">{personName(row.person)}</td>
                        <td data-label="Relationship">{relationshipLabel(row.relationshipType)}</td>
                        <td data-label="Recorded period">{formatDate(row.effectiveFrom)}<span className="ui-family-date-end">{row.effectiveTo ? ` to ${formatDate(row.effectiveTo)}` : " to present"}</span></td>
                        <td data-label="Status" onClick={(event) => event.stopPropagation()}>
                          {actions.manageFamily && row.lifeStatus !== "DECEASED" && (row.isHeadOfHousehold || row.status !== "ENDED") ? (
                            <Select
                              aria-label={`Life status for ${personName(row.person)}`}
                              value={row.lifeStatus}
                              disabled={busy}
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => event.stopPropagation()}
                              onChange={(event) => void run(row.isHeadOfHousehold ? "householdHeadStatus" : "familyStatus", row.relationshipId, { status: event.target.value })}
                            >
                              <option value="ALIVE">Alive</option>
                              <option value="DECEASED">Deceased</option>
                            </Select>
                          ) : (
                            <StatusBadge status={row.lifeStatus} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
                <Pagination
                  currentPage={familyTablePage}
                  totalPages={Math.max(1, Math.ceil(displayRelationships.length / familyPageSize))}
                  totalItems={displayRelationships.length}
                  pageSize={familyPageSize}
                  pageSizeOptions={[5, 10, 20]}
                  onPageChange={setFamilyTablePage}
                  onPageSizeChange={(size) => { setFamilyPageSize(size); setFamilyTablePage(1); }}
                />
                </>
              )}
              <div className="ui-dialog-footer">
                {cursor && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => { setCursor(undefined); setFamilyTablePage(1); }}
                  >
                    First page
                  </Button>
                )}
                {page.hasMore && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => { setCursor(page.nextCursor ?? undefined); setFamilyTablePage(1); }}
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
      {mode === "create" && person && (
        <form
          noValidate
          onSubmit={(e) => {
            const f = validate(e);
            if (!f) return;
            const parsed = EdirValidation.FamilyCreate.safeParse({
              relatedUserId: person.userId,
              relationshipType: f.get("relationshipType"),
              effectiveFrom: f.get("effectiveFrom"),
            });
            if (!parsed.success) {
              setErrors(validationFieldErrors(parsed.error.issues, {
                relationshipType: "family-type",
                effectiveFrom: "family-from",
              }));
              return;
            }
            void run("familyCreate", undefined, parsed.data);
          }}
        >
          {continuing && (
            <Notice>
              This starts a new relationship period after the previous one ended. The earlier record stays in the history.
            </Notice>
          )}
          <p>
            <strong>{personName(person)}</strong> is the related person.
          </p>
          <Field id="family-type" label="Relationship">
            <Select name="relationshipType" value={relationshipType} onChange={(event) => setRelationshipType(event.target.value)} disabled={busy}>
              {Object.entries(types).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
              {customSupportTypes.map((item) => <option key={item.id} value={`CUSTOM_SUPPORT:${item.id}`}>{item.name}</option>)}
            </Select>
          </Field>
          <Field required
            id="family-from"
            label="Effective from"
            error={errors["family-from"]}
          >
            <Input
              name="effectiveFrom"
              type="date"
              required
              min={effectiveFromMin}
              max={today}
              value={effectiveFrom}
              onChange={(event) => setEffectiveFrom(event.target.value)}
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
              {busy ? "Saving..." : continuing ? "Save extended period" : "Save relationship"}
            </Button>
          </div>
        </form>
      )}
      {(mode === "detail" || mode === "end") && detail && (
        <>
          <h4>
            {personName(detail.person)} - {relationshipLabel(detail.relationshipType)}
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
                <StatusBadge status={detail.lifeStatus} />
              </dd>
            </div>
          </dl>
          <h4>History</h4>
          <ul>
            {detail.history.map((h, index) => (
              <li key={index}>
                {h.status === "ACTIVE" ? "Established" : "Ended"}:{" "}
                {formatDate(h.effectiveFrom)}
                {h.effectiveTo && ` - ${formatDate(h.effectiveTo)}`}  -  Recorded{" "}
                {formatDate(h.recordedAt)}
              </li>
            ))}
          </ul>
          {mode === "end" ? (
            <form
              noValidate
              onSubmit={(e) => {
                const f = validate(e);
                if (!f) return;
                const parsed = EdirValidation.FamilyEnd.safeParse({
                  effectiveTo: f.get("effectiveTo"),
                });
                if (!parsed.success) {
                  setErrors(validationFieldErrors(parsed.error.issues, { effectiveTo: "family-to" }));
                  return;
                }
                void run("familyEnd", detail.relationshipId, parsed.data);
              }}
            >
              <p className="ui-help">
                This removes the relationship from the current register while preserving its history. The end date includes that day.
              </p>
              <Field required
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
                  {busy ? "Removing..." : "Confirm removal"}
                </Button>
              </div>
            </form>
          ) : (
            <div className="ui-dialog-footer">
              <Button variant="ghost" disabled={busy} onClick={back}>
                Back to family
              </Button>
              {actions.manageFamily && detail.status === "ENDED" && nextDate(detail.effectiveTo ?? detail.effectiveFrom) <= today && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    const startsOn = nextDate(detail.effectiveTo ?? detail.effectiveFrom);
                    setPerson({
                      userId: detail.relatedUserId,
                      givenName: detail.person.givenName,
                      fatherName: detail.person.fatherName ?? undefined,
                      grandfatherName: detail.person.grandfatherName ?? undefined,
                    });
                    setRelationshipType(detail.relationshipType);
                    setEffectiveFrom(startsOn);
                    setEffectiveFromMin(startsOn);
                    setContinuing(true);
                    setMode("create");
                    setError("");
                  }}
                >
                  Extend relationship
                </Button>
              )}
              {actions.manageFamily && detail.status === "ACTIVE" && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setErrors({});
                    setMode("end");
                  }}
                >
                  Remove relationship
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
