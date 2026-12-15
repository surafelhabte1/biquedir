"use client"; import { useT } from "../../i18n/client";
import { apiMessage } from "../../i18n/api-message";
import { addisCalendarDate } from "../../i18n/ethiopian.ts";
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
  Dialog,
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
  phone: string;
  noPhone: boolean;
  /** The phone belongs to another person record: waiting for "same person?". */
  phoneOwner: { personId: string; personName: string } | null;
  /** The administrator confirmed that person is this family member. */
  confirmed: { personId: string; personName: string } | null;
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
}) { const t = useT();
  const [mode, setMode] = useState<"list" | "batch" | "create" | "detail" | "end">("list");
  const [page, setPage] = useState<EdirContracts.FamilyPage | null>(null),
    [detail, setDetail] = useState<EdirContracts.FamilyDetail | null>(null);
  const [requests, setRequests] = useState<EdirContracts.FamilyRelationshipRequestPage | null>(null);
  const [person, setPerson] = useState<PersonCandidate | null>(null),
    [cursor, setCursor] = useState<string | undefined>();
  const [drafts, setDrafts] = useState<FamilyDraft[]>([]);
  const [customSupportTypes, setCustomSupportTypes] = useState<CustomSupportType[]>([]);
  const [headLifeStatus, setHeadLifeStatus] = useState(membership.headLifeStatus);
  const [successorRelationship, setSuccessorRelationship] = useState<EdirContracts.FamilyRelationship | null>(null);
  const [phoneUpdateTarget, setPhoneUpdateTarget] = useState<EdirContracts.FamilyPage["successionHistory"][number] | null>(null);
  const [successorPhone, setSuccessorPhone] = useState("");
  const [successorError, setSuccessorError] = useState("");
  // The successor phone belongs to another person record: ask whether it is the same person.
  const [phoneOwner, setPhoneOwner] = useState<{ personId: string; personName: string; operation: "householdHeadSuccession" | "householdSuccessorPhone"; body: Record<string, unknown> } | null>(null);
  const [requestPhoneOwner, setRequestPhoneOwner] = useState<{ requestId: string; requestedName: string; personId: string; personName: string } | null>(null);
  const clearSuccessorForm = () => { setSuccessorPhone(""); setSuccessorError(""); setPhoneOwner(null); };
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
    today = addisCalendarDate();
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
      return custom?.name ?? t("Custom relationship");
    }
    return t(label(type));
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
          // Death support may mark the head deceased outside this panel. Use the
          // membership state returned by the fresh family request for successor actions.
          setHeadLifeStatus(familyPage.headLifeStatus);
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
        if (current) setError(t("Family records are unavailable. Please retry."));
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
    operation: "familyDetail" | "familyCreate" | "familyStatus" | "householdHeadStatus" | "householdHeadSuccession" | "householdSuccessorPhone" | "familyEnd" | "familyRequestDecision",
    relationshipId?: string,
    body?: unknown,
    detailMode: "detail" | "end" = "detail",
  ) {
    if (lock.current) return;
    if (operation === "familyStatus" || operation === "householdHeadStatus") {
      const parsed = EdirValidation.FamilyStatus.safeParse(body);
      if (!parsed.success) { setError(validationMessage(parsed.error.issues)); return; }
      body = parsed.data;
    } else if (operation === "householdHeadSuccession") {
      const parsed = EdirValidation.FamilyHeadSuccession.safeParse(body);
      if (!parsed.success) { setError(validationMessage(parsed.error.issues)); return; }
      body = parsed.data;
    } else if (operation === "householdSuccessorPhone") {
      const parsed = EdirValidation.FamilySuccessorPhone.safeParse(body);
      if (!parsed.success) { setSuccessorError(validationMessage(parsed.error.issues)); return; }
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
        if ((operation === "householdHeadSuccession" || operation === "householdSuccessorPhone") && "phoneOwner" in result && result.phoneOwner) {
          setSuccessorError("");
          setPhoneOwner({ personId: result.phoneOwner.personId, personName: result.phoneOwner.personName, operation, body: body as Record<string, unknown> });
        } else if (operation === "familyRequestDecision" && "phoneOwner" in result && result.phoneOwner && relationshipId) {
          setRequestPhoneOwner({ requestId: relationshipId, requestedName: requests?.requests.find((request) => request.requestId === relationshipId)?.relatedPersonName ?? "", personId: result.phoneOwner.personId, personName: result.phoneOwner.personName });
        } else if (operation === "householdHeadSuccession" || operation === "householdSuccessorPhone") setSuccessorError(apiMessage(t, result.message));
        else setError(apiMessage(t, result.message));
        return;
      }
      if (operation === "familyDetail") {
        setDetail(result.value as EdirContracts.FamilyDetail);
        setMode(detailMode);
      } else if (operation === "familyStatus" || operation === "householdHeadStatus") {
        const status = (body as { status: string }).status;
        if (operation === "householdHeadStatus") setHeadLifeStatus(status as "ALIVE" | "DECEASED");
        setSuccess(operation === "householdHeadStatus"
          ? t("Head of the household marked {status}.", { status: status.toLowerCase() })
          : t("Family member marked {status}.", { status: status.toLowerCase() }));
        setRevision((value) => value + 1);
      } else if (operation === "householdHeadSuccession") {
        const value = result.value as { phone?: string | null; hasSignIn?: boolean; verificationRequired?: boolean };
        setHeadLifeStatus("ALIVE");
        setSuccess(!value.phone
          ? t("Household successor assigned. They can sign in once a phone number is added for them.")
          : value.hasSignIn && !value.verificationRequired
            ? t("Household successor assigned. They sign in with their existing account.")
            : value.hasSignIn
              ? t("Household successor assigned. Before signing in, the successor must verify the new phone number with an SMS code and set a new password.")
              : t("Household successor assigned. The successor sets up their own sign-in on the Set up password page with an SMS code."));
        setSuccessorRelationship(null);
        clearSuccessorForm();
        setRevision((value) => value + 1);
      } else if (operation === "householdSuccessorPhone") {
        const value = result.value as { hasSignIn?: boolean; verificationRequired?: boolean };
        setSuccess(value.hasSignIn && !value.verificationRequired
          ? t("Successor phone number updated. They sign in with their existing account.")
          : value.hasSignIn
            ? t("Successor phone number updated. Before signing in, the successor must verify it with an SMS code and set a new password.")
            : t("Successor phone number updated. The successor sets up their own sign-in on the Set up password page with an SMS code."));
        setPhoneUpdateTarget(null);
        clearSuccessorForm();
        setRevision((value) => value + 1);
      } else if (operation === "familyRequestDecision") {
        const decision = (body as { decision: "APPROVED" | "REJECTED" }).decision;
        setRequestPhoneOwner(null);
        setSuccess(decision === "APPROVED" ? t("Family request approved and added to the member's register.") : t("Family request rejected."));
        setRevision((value) => value + 1);
      } else {
        setSuccess(
          operation === "familyEnd"
            ? t("Relationship removed from the current register. Its history is preserved.")
            : continuing
              ? t("Relationship continued in a new period. The previous record remains in history.")
              : t("Relationship recorded."),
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
      if (operation === "householdHeadSuccession" || operation === "householdSuccessorPhone") setSuccessorError(t("We couldn't complete this action. Please retry."));
      else setError(t("We couldn't complete this action. Please retry."));
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }
  const relationships = page?.relationships ?? [];
  const headOfHousehold: EdirContracts.FamilyRelationship & { isHeadOfHousehold: boolean; isHistoricalHouseholdHead: boolean } = {
    relationshipId: "head-of-household",
    membershipId: membership.membershipId,
    relatedUserId: membership.userId,
    relationshipType: "HEAD_OF_HOUSEHOLD",
    effectiveFrom: membership.joinDate,
    effectiveTo: null,
    status: "ACTIVE",
    lifeStatus: headLifeStatus,
    person: page?.currentHead.person ?? membership.person,
    isHeadOfHousehold: true,
    isHistoricalHouseholdHead: false,
  };
  const historicalHeads = (page?.successionHistory ?? []).map((entry) => ({
    relationshipId: `historical-head-${entry.successionId}`,
    membershipId: membership.membershipId,
    relatedUserId: entry.previousHeadUserId,
    relationshipType: "HEAD_OF_HOUSEHOLD",
    effectiveFrom: page?.successionHistory.find((prior) => prior.successorUserId === entry.previousHeadUserId)?.effectiveAt.slice(0, 10) ?? membership.joinDate,
    effectiveTo: entry.effectiveAt.slice(0, 10),
    status: "ENDED",
    lifeStatus: "DECEASED" as const,
    person: {
      givenName: entry.previousHeadName,
      fatherName: "",
      grandfatherName: "",
      phone: entry.previousPhone,
    },
    isHeadOfHousehold: false,
    isHistoricalHouseholdHead: true,
  }));
  const displayRelationships = cursor
    ? relationships.map((relationship) => ({ ...relationship, isHeadOfHousehold: false, isHistoricalHouseholdHead: false }))
    : [headOfHousehold, ...historicalHeads, ...relationships.map((relationship) => ({ ...relationship, isHeadOfHousehold: false, isHistoricalHouseholdHead: false }))];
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
      phone: "",
      noPhone: false,
      phoneOwner: null,
      confirmed: null,
      error: "",
    };
  }
  function updateDraft(key: string, update: Partial<FamilyDraft>) {
    setDrafts((current) => current.map((draft) => draft.key === key ? { ...draft, ...update } : draft));
  }
  async function saveDrafts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !drafts.length) return;
    if (drafts.some((draft) => draft.phoneOwner)) return;
    const results = new Map(drafts.map((draft) => [draft.key, EdirValidation.FamilyCreate.safeParse({
      relatedPersonName: draft.name.trim(),
      relationshipType: draft.relationshipType,
      effectiveFrom: draft.effectiveFrom,
      ...(draft.noPhone ? { noPhone: true } : draft.phone.trim() ? { phone: draft.phone } : {}),
      ...(draft.confirmed && !draft.noPhone ? { confirmedPersonId: draft.confirmed.personId } : {}),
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
          if ("phoneOwner" in result && result.phoneOwner) updateDraft(draft.key, { phoneOwner: { personId: result.phoneOwner.personId, personName: result.phoneOwner.personName }, error: "" });
          else updateDraft(draft.key, { error: apiMessage(t, result.message) });
        }
      }
      if (completed.size) {
        setDrafts((current) => current.filter((draft) => !completed.has(draft.key)));
        setRevision((value) => value + 1);
        setCursor(undefined);
        setFamilyTablePage(1);
        setSuccess(t(completed.size === 1 ? "{count} family relationship recorded." : "{count} family relationships recorded.", { count: completed.size }));
      }
      if (failures === 0) {
        setMode("list");
        setDrafts([]);
      }
    } catch {
      setError(t("We couldn't save the family relationships. Retry the rows that remain in the form."));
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
    <section className="ui-family-panel" aria-label={t("Family")}>
      <h3>{t("Family / Related persons")}</h3>
      {error && <Notice tone="error">{error}</Notice>}
      {success && (
        <Notice tone="success" onDismiss={() => setSuccess("")}>
          {success}
        </Notice>
      )}
      {(mode === "list" || mode === "batch") && (
        <>
          {requests?.requests.some((request) => request.status === "PENDING") && (
            <section className="ui-family-requests" aria-label={t("Member family requests")}>
              <h4>{t("Member-submitted requests")}</h4>
              {requestPhoneOwner && (
                <div className="ui-notice ui-notice--info edir-phone-owner" role="alert">
                  <p>{t("The phone number of {requested} belongs to {name}. Is {requested} the same person?", { requested: requestPhoneOwner.requestedName, name: requestPhoneOwner.personName || t("another person") })}</p>
                  <p>{t("If yes, the existing record is added to this household. If not, reject the request and ask the member for the right number.")}</p>
                  <div className="edir-phone-owner-actions">
                    <Button type="button" disabled={busy} onClick={() => void run("familyRequestDecision", requestPhoneOwner.requestId, { decision: "APPROVED", confirmedPersonId: requestPhoneOwner.personId })}>{t("Yes, same person")}</Button>
                    <Button type="button" variant="secondary" disabled={busy} onClick={() => setRequestPhoneOwner(null)}>{t("Cancel")}</Button>
                  </div>
                </div>
              )}
              <DataTable caption={t("Pending family relationship requests")}>
                <thead><tr><th>{t("Name")}</th><th>{t("Phone number")}</th><th>{t("Relationship")}</th><th>{t("Effective from")}</th><th>{t("Submitted")}</th><th>{t("Review")}</th></tr></thead>
                <tbody>{requests.requests.filter((request) => request.status === "PENDING").map((request) => (
                  <tr key={request.requestId} data-family-request-id={request.requestId} className={request.requestId === focusRequestId ? "ui-family-request-focused" : undefined}>
                    <td>{request.relatedPersonName}</td>
                    <td>{request.relatedPersonPhone ?? t("No phone")}</td>
                    <td>{relationshipLabel(request.relationshipType)}</td>
                    <td>{formatDate(request.effectiveFrom, t.locale)}</td>
                    <td>{formatDate(request.submittedAt, t.locale)}</td>
                    <td><div className="ui-actions">
                      {actions.manageFamily && actions.createPerson && <Button type="button" disabled={busy} onClick={() => void run("familyRequestDecision", request.requestId, { decision: "APPROVED" })}>{t("Approve")}</Button>}
                      {actions.manageFamily && <Button type="button" variant="ghost" disabled={busy} onClick={() => void run("familyRequestDecision", request.requestId, { decision: "REJECTED" })}>{t("Reject")}</Button>}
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
              <DataTable caption={t("New family relationships")}>
                <thead><tr><th>{t("Name")}</th><th>{t("Relationship")}</th><th>{t("Effective from")}</th></tr></thead>
                <tbody>
                  {drafts.map((draft, index) => (
                    <tr key={draft.key}>
                      <td data-label={t("Person")}>
                        <div className="ui-field">
                          <Input
                            aria-label={t("Family member name")}
                            aria-invalid={Boolean(draft.error)}
                            value={draft.name}
                            onChange={(event) => {
                              const name = event.target.value;
                              updateDraft(draft.key, { name, error: "" });
                            }}
                            placeholder={t("Enter a person's name")}
                            maxLength={200}
                            disabled={busy}
                          />
                          {draft.error && <p className="ui-field-error" role="alert">{draft.error}</p>}
                        </div>
                        <div className="family-phone-field">
                          <Input
                            aria-label={t("Phone number for row {index}", { index: index + 1 })}
                            type="tel"
                            inputMode="tel"
                            value={draft.noPhone ? "" : draft.phone}
                            onChange={(event) => updateDraft(draft.key, { phone: event.target.value, phoneOwner: null, confirmed: null, error: "" })}
                            placeholder={t("09, 07 or +251")}
                            disabled={busy || draft.noPhone}
                          />
                          <label className="family-no-phone">
                            <input type="checkbox" checked={draft.noPhone} onChange={(event) => updateDraft(draft.key, { noPhone: event.target.checked, phoneOwner: null, confirmed: null, error: "" })} disabled={busy} />
                            {t("No phone")}
                          </label>
                          {draft.phoneOwner && (
                            <div className="edir-phone-owner" role="alert">
                              <p>{draft.phoneOwner.personName
                                ? t("This phone number belongs to {name}. Is this family member the same person?", { name: draft.phoneOwner.personName })
                                : t("This phone number belongs to another person. Is this family member the same person?")}</p>
                              <div className="edir-phone-owner-actions">
                                <Button type="button" disabled={busy} onClick={() => updateDraft(draft.key, { confirmed: draft.phoneOwner, phoneOwner: null })}>{t("Yes, same person")}</Button>
                                <Button type="button" variant="secondary" disabled={busy} onClick={() => updateDraft(draft.key, { phone: "", phoneOwner: null, confirmed: null })}>{t("No, use another number")}</Button>
                              </div>
                            </div>
                          )}
                          {draft.confirmed && !draft.noPhone && <p className="family-phone-confirmed">{t("Uses the existing record of {name}.", { name: draft.confirmed.personName || t("that person") })}</p>}
                        </div>
                      </td>
                      <td data-label={t("Relationship")}>
                        <Select aria-label={t("Relationship type for row {index}", { index: index + 1 })} value={draft.relationshipType} onChange={(event) => updateDraft(draft.key, { relationshipType: event.target.value })} disabled={busy}>
                          {Object.entries(types).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                          {customSupportTypes.map((item) => <option key={item.id} value={`CUSTOM_SUPPORT:${item.id}`}>{item.name}</option>)}
                        </Select>
                      </td>
                      <td data-label={t("Effective from")}><Input aria-label={t("Effective date for row {index}", { index: index + 1 })} type="date" required max={today} value={draft.effectiveFrom} onChange={(event) => updateDraft(draft.key, { effectiveFrom: event.target.value })} disabled={busy} /></td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <div className="ui-family-entry-add">
                <Button type="button" variant="secondary" disabled={busy} onClick={() => setDrafts((current) => [...current, newDraft()])}>
                  <span aria-hidden="true">+</span> {t("Add another family member")}
                </Button>
              </div>
              <div className="ui-dialog-footer">
                <Button type="button" variant="ghost" disabled={busy} onClick={() => { setDrafts([]); setMode("list"); }}>{t("Cancel")}</Button>
                <Button type="submit" disabled={busy || !drafts.length || drafts.some((draft) => draft.phoneOwner)}>{busy ? t("Saving...") : drafts.length === 1 ? t("Save relationship") : t("Save relationships")}</Button>
              </div>
            </form>
          )}
          {!actions.readFamily ? (
            <Notice>
              {t("Family read access is required to view this register.")}
            </Notice>
          ) : loading ? (
            <LoadingState label={t("Loading family...")} />
          ) : page ? (
            <>
              {displayRelationships.length > 0 && (
                <>
                <DataTable caption={t("Family / related persons")}>
                  <thead>
                    <tr>
                      <th>{t("Related person")}</th>
                      <th>{t("Relationship")}</th>
                      <th>{t("Recorded period")}</th>
                      <th>{t("Status")}</th>
                      {actions.manageFamily && <th>{t("Action")}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRelationships.map((row) => (
                      <tr
                        key={row.relationshipId}
                        className={row.isHeadOfHousehold || row.isHistoricalHouseholdHead ? undefined : "ui-family-row"}
                        tabIndex={row.isHeadOfHousehold || row.isHistoricalHouseholdHead ? undefined : 0}
                        role={row.isHeadOfHousehold || row.isHistoricalHouseholdHead ? undefined : "button"}
                        aria-label={row.isHeadOfHousehold || row.isHistoricalHouseholdHead ? undefined : `View ${personName(row.person)} relationship details`}
                        onClick={row.isHeadOfHousehold || row.isHistoricalHouseholdHead ? undefined : () => void run("familyDetail", row.relationshipId)}
                        onKeyDown={(event) => {
                          if (row.isHeadOfHousehold || row.isHistoricalHouseholdHead) return;
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            void run("familyDetail", row.relationshipId);
                          }
                        }}
                      >
                        <td data-label={t("Related person")}>{personName(row.person)}</td>
                        <td data-label={t("Relationship")}>{row.isHistoricalHouseholdHead ? t("Former head") : relationshipLabel(row.relationshipType)}</td>
                        <td data-label={t("Recorded period")}>{formatDate(row.effectiveFrom, t.locale)}<span className="ui-family-date-end">{row.effectiveTo ? ` ${t("to {date}", { date: formatDate(row.effectiveTo, t.locale) })}` : ` ${t("to present")}`}</span></td>
                        <td data-label={t("Status")} onClick={(event) => event.stopPropagation()}>
                          {actions.manageFamily && row.lifeStatus !== "DECEASED" && (row.isHeadOfHousehold || row.status !== "ENDED") ? (
                            <Select
                              aria-label={t("Life status for {person}", { person: personName(row.person) })}
                              value={row.lifeStatus}
                              disabled={busy}
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => event.stopPropagation()}
                              onChange={(event) => void run(row.isHeadOfHousehold ? "householdHeadStatus" : "familyStatus", row.relationshipId, { status: event.target.value })}
                            >
                              <option value="ALIVE">{t("Alive")}</option>
                              <option value="DECEASED">{t("Deceased")}</option>
                            </Select>
                          ) : (
                            <StatusBadge status={row.lifeStatus} />
                          )}
                        </td>
                        {actions.manageFamily && (
                          <td data-label={t("Action")} onClick={(event) => event.stopPropagation()}>
                          {!row.isHeadOfHousehold && !row.isHistoricalHouseholdHead && headLifeStatus === "DECEASED" && row.status === "ACTIVE" && !row.effectiveTo && row.lifeStatus === "ALIVE" ? (
                              <Button type="button" variant="secondary" disabled={busy || workspace.status !== "ACTIVE"} onClick={() => {
                                setSuccess("");
                                setError("");
                                setSuccessorError("");
                                setSuccessorRelationship(row);
                                setSuccessorPhone("");
                              }}>{t("Assign successor")}</Button>
                            ) : row.isHistoricalHouseholdHead ? (
                              <span aria-hidden="true">-</span>
                            ) : row.isHeadOfHousehold && page?.successionHistory.length ? (
                              <span>{t("Successor assigned")}</span>
                            ) : <span aria-hidden="true">-</span>}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              {page.successionHistory.length > 0 && (
                <section className="ui-family-requests" aria-label={t("Household head succession history")}>
                  <h4>{t("Head of household history")}</h4>
                  <DataTable caption={t("Household head succession history")}>
                    <thead><tr><th>{t("Previous head")}</th><th>{t("Successor")}</th><th>{t("Successor phone")}</th><th>{t("Recorded")}</th>{actions.manageFamily && <th>{t("Action")}</th>}</tr></thead>
                    <tbody>{page.successionHistory.map((entry) => (
                      <tr key={entry.successionId}>
                        <td>{entry.previousHeadName}</td><td>{entry.successorName}</td><td>{entry.successorPhone ?? "-"}</td><td>{formatDate(entry.recordedAt, t.locale)}</td>
                        {actions.manageFamily && <td>{entry.successorUserId === page.currentHead.userId ? <Button type="button" variant="secondary" disabled={busy || workspace.status !== "ACTIVE"} onClick={() => { setSuccessorError(""); setSuccessorPhone(""); setPhoneUpdateTarget(entry); }}>{t("Add / update phone")}</Button> : <span aria-hidden="true">-</span>}</td>}
                      </tr>
                    ))}</tbody>
                  </DataTable>
                </section>
              )}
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
      {successorRelationship && (
        <Dialog title={t("Assign household successor")} description={`Assign ${personName(successorRelationship.person)} as the new head of this household.`} busy={busy} onClose={() => { setSuccessorRelationship(null); clearSuccessorForm(); }}>
          <form noValidate onSubmit={(event) => {
            event.preventDefault();
            const parsed = EdirValidation.FamilyHeadSuccession.safeParse({ relationshipId: successorRelationship.relationshipId, ...(successorPhone.trim() ? { phone: successorPhone } : {}) });
            if (!parsed.success) { setSuccessorError(validationMessage(parsed.error.issues)); return; }
            void run("householdHeadSuccession", undefined, parsed.data);
          }}>
            <Notice>{t("Enter the successor's own phone number. It becomes their sign-in number and receives the household's SMS. Leave it blank if they have no phone yet; you can add it later.")}</Notice>
            {successorError && <Notice tone="error">{successorError}</Notice>}
            <Field id="successor-phone" label={t("Successor phone number")}>
              <Input id="successor-phone" type="tel" inputMode="tel" autoComplete="tel" value={successorPhone} onChange={(event) => { setSuccessorPhone(event.target.value); setPhoneOwner(null); }} placeholder={t("09, 07 or +251")} disabled={busy} />
            </Field>
            {phoneOwner && phoneOwner.operation === "householdHeadSuccession" && (
              <div className="ui-notice ui-notice--info edir-phone-owner" role="alert">
                <p>{phoneOwner.personName
                  ? t("This phone number belongs to {name}. Is the successor the same person?", { name: phoneOwner.personName })
                  : t("This phone number belongs to another person. Is the successor the same person?")}</p>
                <p>{t("If yes, the successor uses that person's existing record and account.")}</p>
                <div className="edir-phone-owner-actions">
                  <Button type="button" disabled={busy} onClick={() => void run(phoneOwner.operation, undefined, { ...phoneOwner.body, confirmedPersonId: phoneOwner.personId })}>{t("Yes, same person")}</Button>
                  <Button type="button" variant="secondary" disabled={busy} onClick={() => { setPhoneOwner(null); document.getElementById("successor-phone")?.focus(); }}>{t("No, use another number")}</Button>
                </div>
              </div>
            )}

            <div className="ui-dialog-footer">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSuccessorRelationship(null); clearSuccessorForm(); }}>{t("Cancel")}</Button>
              <Button type="submit" disabled={busy || !!phoneOwner}>{busy ? t("Assigning...") : t("Confirm successor")}</Button>
            </div>
          </form>
        </Dialog>
      )}
      {phoneUpdateTarget && (
        <Dialog title={t("Add successor phone number")} description={t("Set the phone used for {successorName}'s household SMS and sign-in.", { successorName: phoneUpdateTarget.successorName })} busy={busy} onClose={() => { if (!busy) { setPhoneUpdateTarget(null); clearSuccessorForm(); } }}>
          <form noValidate onSubmit={(event) => {
            event.preventDefault();
            const parsed = EdirValidation.FamilySuccessorPhone.safeParse({ phone: successorPhone });
            if (!parsed.success) { setSuccessorError(validationMessage(parsed.error.issues)); return; }
            void run("householdSuccessorPhone", undefined, parsed.data);
          }}>
            <Field id="successor-phone-update" label={t("Successor phone number")} required error={successorError}>
              <Input id="successor-phone-update" type="tel" inputMode="tel" autoComplete="tel" value={successorPhone} onChange={(event) => { setSuccessorPhone(event.target.value); setSuccessorError(""); setPhoneOwner(null); }} placeholder={t("09, 07 or +251")} disabled={busy} required />
            </Field>
            {phoneOwner && phoneOwner.operation === "householdSuccessorPhone" && (
              <div className="ui-notice ui-notice--info edir-phone-owner" role="alert">
                <p>{phoneOwner.personName
                  ? t("This phone number belongs to {name}. Is the successor the same person?", { name: phoneOwner.personName })
                  : t("This phone number belongs to another person. Is the successor the same person?")}</p>
                <p>{t("If yes, the successor uses that person's existing record and account.")}</p>
                <div className="edir-phone-owner-actions">
                  <Button type="button" disabled={busy} onClick={() => void run(phoneOwner.operation, undefined, { ...phoneOwner.body, confirmedPersonId: phoneOwner.personId })}>{t("Yes, same person")}</Button>
                  <Button type="button" variant="secondary" disabled={busy} onClick={() => { setPhoneOwner(null); document.getElementById("successor-phone-update")?.focus(); }}>{t("No, use another number")}</Button>
                </div>
              </div>
            )}

            <div className="ui-dialog-footer">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => { setPhoneUpdateTarget(null); clearSuccessorForm(); }}>{t("Cancel")}</Button>
              <Button type="submit" disabled={busy || !successorPhone.trim() || !!phoneOwner}>{busy ? t("Saving...") : t("Save phone number")}</Button>
            </div>
          </form>
        </Dialog>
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
              {t("This starts a new relationship period after the previous one ended. The earlier record stays in the history.")}
            </Notice>
          )}
          <p>
            {t("{name} is the related person.", { name: personName(person) })}
          </p>
          <Field id="family-type" label={t("Relationship")}>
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
            label={t("Effective from")}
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
              {busy ? t("Saving...") : continuing ? t("Save extended period") : t("Save relationship")}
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
              <dt>{t("Effective from")}</dt>
              <dd>{formatDate(detail.effectiveFrom, t.locale)}</dd>
            </div>
            <div>
              <dt>{t("Effective to")}</dt>
              <dd>
                {detail.effectiveTo
                  ? formatDate(detail.effectiveTo, t.locale)
                  : t("Current")}
              </dd>
            </div>
            <div>
              <dt>{t("Status")}</dt>
              <dd>
                <StatusBadge status={detail.lifeStatus} />
              </dd>
            </div>
          </dl>
          <h4>{t("History")}</h4>
          <ul>
            {detail.history.map((h, index) => (
              <li key={index}>
                {h.status === "ACTIVE" ? t("Established") : t("Ended")}:{" "}
                {formatDate(h.effectiveFrom, t.locale)}
                {h.effectiveTo && ` - ${formatDate(h.effectiveTo, t.locale)}`}  -  Recorded{" "}
                {formatDate(h.recordedAt, t.locale)}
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
                {t("This removes the relationship from the current register while preserving its history. The end date includes that day.")}
              </p>
              <Field required
                id="family-to"
                label={t("Effective to")}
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
                  {busy ? t("Removing...") : t("Confirm removal")}
                </Button>
              </div>
            </form>
          ) : (
            <div className="ui-dialog-footer">
              <Button variant="ghost" disabled={busy} onClick={back}>
                {t("Back to family")}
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
