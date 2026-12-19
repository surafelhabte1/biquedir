"use client"; import { useT } from "../../i18n/client";
import { addisCalendarDate } from "../../i18n/ethiopian.ts";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { Button } from "../../components/ui/button";
import { Field } from "../../components/ui/field";
import { Dialog } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import { DataTable } from "../../components/ui/table";
import { Pagination } from "../../components/ui/pagination";
import { DirectoryToolbar } from "../../components/ui/directory";
import { validationMessage } from "../../components/ui/forms";
import { EvidenceUpload } from "../../components/ui/evidence-upload";
import { EdirValidation } from "../../../../../packages/validation/src/index.ts";
import { evidenceHint, isTransfer, paymentMethodOptions } from "../../lib/payment-methods";
import { manageEdirBenefits } from "./benefits-actions";
import { submitMemberDeathEvent } from "../workspace/member-benefit-actions";
import { PaymentHistory } from "./payment-history";
import { formatEthiopian } from "../../i18n/ethiopian.ts";
import { StatusBadge } from "../../components/ui/badge";
import { Notice } from "../../components/ui/alert";

/** A member's death report waits for an officer before support or activities. */
const isPendingReview = (event: { status: string }) => event.status === "PENDING_REVIEW";
const isRejected = (event: { status: string }) => event.status === "REJECTED";
function DeathEventStatus({ status }: { status: string }) {
  if (status === "PENDING_REVIEW") return <StatusBadge status="PENDING" label="Pending review" />;
  if (status === "REJECTED") return <StatusBadge status="REJECTED" label="Not accepted" />;
  return <StatusBadge status="APPROVED" label="Confirmed" />;
}

type PersonChoice = { userId: string; name: string; relationship: string; reported?: boolean };
type Membership = { membershipId: string; memberNumber: string; memberName: string; currentHeadName?: string | null; workspaceName: string; people: PersonChoice[] };
type EventRow = { eventId: string; membershipId: string | null; memberNumber: string; memberName?: string; householdNameWhenRecorded?: string | null; workspaceName?: string; subjectName: string; dateOfDeath: string | null; description?: string | null; reportedAt: string; status: string };
type BenefitCase = { caseId: string; eventId: string | null; membershipId: string; memberNumber: string; memberName?: string; workspaceName?: string; subjectName: string; relationship?: string; benefitType: string; eligibilityStatus: string; status: string; openedAt: string; paidAmount?: string; remainingAmount?: string; approval: { decision: string; amount: string | null; currency: string; note?: string | null } | null; fulfillments: { type: string; amount: string | null; currency: string; date: string | null; status: string; reference: string | null; paymentMethod?: string; evidence?: { fileId: string; filename: string; mediaType: string } | null }[] };
type EventAssistance = { eventId: string; assignmentId: string; membershipId: string; memberNumber: string; memberName?: string; workspaceName?: string; subjectName?: string; dateOfDeath?: string | null; activityType: string; assignmentRole?: "COORDINATOR" | "MEMBER"; coordinatorName?: string | null; scheduledDate: string | null; note: string | null; status: string };
export type BenefitPageData = { memberships: Membership[]; events: EventRow[]; cases: BenefitCase[]; eventAssistance?: EventAssistance[]; amountSettings?: { supportAmounts: Record<string, string>; customSupportAmounts?: { id: string; name: string; amount: string }[] } };

function detailLabel(value: string) {
  return value.replaceAll("_", " ").toLocaleLowerCase().split(" ").map((word) => word ? word[0]!.toLocaleUpperCase() + word.slice(1) : word).join(" ");
}

function detailAmount(amount: string, currency: string) {
  const value = Number(amount);
  return `${Number.isFinite(value) ? value.toLocaleString("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : amount} ${currency}`;
}

function defaultActivityDateTime() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5, 0, 0);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function localActivityDateTimeNow() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function EdirBenefitsPage({ tenantId, workspaceId, memberView, initial, showOpenCases = false, focusEventId }: { tenantId: string; workspaceId?: string; memberView: boolean; initial: BenefitPageData; showOpenCases?: boolean; focusEventId?: string }) { const t = useT();
  const [data, setData] = useState(initial);
  const [selectedMemberKey, setSelectedMemberKey] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"report" | "support" | "obligation" | null>(null);
  const [membershipId, setMembershipId] = useState(initial.memberships[0]?.membershipId ?? "");
  const [subjectUserId, setSubjectUserId] = useState(initial.memberships[0]?.people[0]?.userId ?? "");
  const [dateOfDeath, setDateOfDeath] = useState("");
  const [description, setDescription] = useState("");
  const [supportNote, setSupportNote] = useState("");
  const [supportPaymentAmount, setSupportPaymentAmount] = useState("");
  const [supportPaymentMethod, setSupportPaymentMethod] = useState("CASH");
  const [supportReference, setSupportReference] = useState("");
  const [supportEvidenceFileId, setSupportEvidenceFileId] = useState<string>();
  const [activityType, setActivityType] = useState("COOKING");
  const [activityDate, setActivityDate] = useState(defaultActivityDateTime);
  const [activityNote, setActivityNote] = useState("");
  const [selectedObligationMembers, setSelectedObligationMembers] = useState<Set<string>>(new Set());
  const [activityRoles, setActivityRoles] = useState<Record<string, "COORDINATOR" | "MEMBER">>({});
  const [memberSearch, setMemberSearch] = useState("");
  const [memberSelectionPage, setMemberSelectionPage] = useState(1);
  const [memberMatches, setMemberMatches] = useState(initial.memberships.slice(0, 5));
  const [memberMatchCount, setMemberMatchCount] = useState(initial.memberships.length);
  const [memberSearchLoading, setMemberSearchLoading] = useState(false);
  const [memberSearchError, setMemberSearchError] = useState("");
  const [eventSearch, setEventSearch] = useState("");
  const [eventFilter, setEventFilter] = useState("ALL");
  const [review, setReview] = useState<"confirm" | "reject" | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [error, setError] = useState("");
  const [busy, startTransition] = useTransition();
  const selectedMembership = data.memberships.find((item) => item.membershipId === membershipId);
  const eventGroups = Array.from(data.events.reduce((groups, event) => {
    const key = event.membershipId ?? event.eventId;
    const group = groups.get(key) ?? { key, membershipId: event.membershipId, memberNumber: event.memberNumber, memberName: event.memberName ?? event.workspaceName ?? t("EDIR member"), events: [] as EventRow[] };
    group.events.push(event);
    groups.set(key, group);
    return groups;
  }, new Map<string, { key: string; membershipId: string | null; memberNumber: string; memberName: string; events: EventRow[] }>() ).values());
  const selectedGroup = eventGroups.find((group) => group.key === selectedMemberKey) ?? null;
  const people = selectedMembership?.people ?? [];
  useEffect(() => {
    if (!focusEventId) return;
    const event = initial.events.find((item) => item.eventId === focusEventId);
    if (!event) return;
    setSelectedMemberKey(event.membershipId ?? event.eventId);
    setSelectedEventRowId(event.eventId);
  // Dashboard links open the matching event detail panel.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusEventId, initial.events]);
  useEffect(() => {
    if (memberView || (dialog !== "report" && dialog !== "obligation") || !workspaceId) return;
    let current = true;
    const timer = setTimeout(async () => {
      setMemberSearchLoading(true);
      setMemberSearchError("");
      const result = await manageEdirBenefits(tenantId, workspaceId, "benefitMembers", { q: memberSearch, page: memberSelectionPage });
      if (!current) return;
      if (result.ok) {
        const response = result.value as { memberships: Membership[]; total: number };
        setMemberMatches(response.memberships);
        setMemberMatchCount(response.total);
        setData((current) => ({ ...current, memberships: [...current.memberships.filter((member) => !response.memberships.some((match) => match.membershipId === member.membershipId)), ...response.memberships] }));
        if (dialog === "report" && !memberSearch.trim() && memberSelectionPage === 1 && response.memberships[0]) {
          setMembershipId(response.memberships[0].membershipId);
          setSubjectUserId(response.memberships[0].people[0]?.userId ?? "");
        }
      } else setMemberSearchError(result.message);
      setMemberSearchLoading(false);
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [dialog, memberSearch, memberSelectionPage, memberView, tenantId, workspaceId]);
  const [eventPage, setEventPage] = useState(1);
  const [selectedEventRowId, setSelectedEventRowId] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState(10);
  const pages = <T,>(items: T[], page: number) => items.slice((page - 1) * pageSize, page * pageSize);
  const selectedPanelEvent = selectedGroup?.events.find((event) => event.eventId === selectedEventRowId) ?? selectedGroup?.events[0] ?? null;
  const selectedPanelCases = selectedPanelEvent ? data.cases.filter((item) => item.eventId === selectedPanelEvent.eventId) : [];
  const affectedRelationship = selectedPanelCases[0]?.relationship ?? (selectedPanelEvent?.membershipId
    ? data.memberships.find((item) => item.membershipId === selectedPanelEvent.membershipId)?.people.find((person) => person.name === selectedPanelEvent.subjectName)?.relationship ?? "HEAD_OF_HOUSEHOLD"
    : "HEAD_OF_HOUSEHOLD");
  const relationshipCustomSupport = affectedRelationship.startsWith("CUSTOM_SUPPORT:")
    ? data.amountSettings?.customSupportAmounts?.find((item) => item.id === affectedRelationship.slice("CUSTOM_SUPPORT:".length))
    : undefined;
  const configuredSupportAmount = relationshipCustomSupport?.amount ?? data.amountSettings?.supportAmounts[affectedRelationship] ?? "";
  const relationshipSupportLabel = relationshipCustomSupport?.name ?? detailLabel(affectedRelationship);
  const hasAnyConfiguredSupportAmount = Number(configuredSupportAmount) > 0;
  const selectedPanelAssistance = selectedPanelEvent ? (data.eventAssistance ?? []).filter((item) => item.eventId === selectedPanelEvent.eventId) : [];
  const selectedSupportCase = selectedPanelCases.find((item) => item.approval?.decision === "APPROVED");
  const supportTotalAmount = selectedSupportCase?.approval?.amount ?? configuredSupportAmount;
  const supportPaidAmount = Number(selectedSupportCase?.paidAmount ?? selectedSupportCase?.fulfillments.reduce((total, payment) => total + Number(payment.amount ?? 0), 0) ?? 0);
  const supportRemainingAmount = Math.max(0, Number(selectedSupportCase?.remainingAmount ?? (Number(supportTotalAmount || 0) - supportPaidAmount)));
  const supportAlreadyRecorded = supportRemainingAmount <= 0;
  // Compared in cents so floating point drift never blocks an exact remaining amount.
  const supportAmountError = supportPaymentAmount.trim() && Number(supportPaymentAmount) > 0 && Math.round(Number(supportPaymentAmount) * 100) > Math.round(supportRemainingAmount * 100)
    ? t("The amount cannot be more than the remaining support amount of {supportRemainingAmount}.", { supportRemainingAmount: detailAmount(supportRemainingAmount.toFixed(2), "ETB") })
    : "";
  const assignableMembers = memberMatches.filter((item) => item.membershipId !== selectedPanelEvent?.membershipId);
  const filteredEventGroups = eventGroups.filter((group) => {
    const matchesSearch = `${group.memberName} ${group.memberNumber} ${group.events.map((event) => `${event.subjectName} ${event.description ?? ""}`).join(" ")}`.toLocaleLowerCase().includes(eventSearch.trim().toLocaleLowerCase());
    const matchesFilter = eventFilter === "ALL"
      || (eventFilter === "PENDING_REVIEW" ? group.events.some(isPendingReview) : eventFilter === "MULTIPLE" ? group.events.length > 1 : group.events.length === 1);
    return matchesSearch && matchesFilter;
  });
  const filteredOpenCases = data.cases.filter((item) => item.status === "OPEN" && `${item.memberName ?? ""} ${item.workspaceName ?? ""} ${item.memberNumber} ${item.subjectName} ${item.benefitType}`.toLocaleLowerCase().includes(eventSearch.trim().toLocaleLowerCase()) && (eventFilter === "ALL" || item.benefitType === eventFilter));
  const eventFilterOptions = showOpenCases
    ? [...new Set(data.cases.filter((item) => item.status === "OPEN").map((item) => item.benefitType))].sort()
    : ["PENDING_REVIEW", "ONE", "MULTIPLE"];
  const refresh = () => window.location.reload();
  function submitReport(event: FormEvent) {
    event.preventDefault(); setError("");
    const parsed = EdirValidation.BenefitDeathEventCreate.safeParse({ membershipId, subjectUserId, dateOfDeath, description });
    if (!parsed.success) { setError(validationMessage(parsed.error.issues)); return; }
    startTransition(async () => {
      // Members report through the member portal; officers record the event directly.
      const result = memberView
        ? await submitMemberDeathEvent(tenantId, parsed.data)
        : workspaceId ? await manageEdirBenefits(tenantId, workspaceId, "reportDeathEvent", parsed.data) : { ok: false as const, message: t("Choose an EDIR workspace.") };
      if (!result.ok) { setError(result.message); return; }
      const created = result.value as { eventId: string; caseId: string; status: string; memberName?: string; householdNameWhenRecorded?: string; subjectName?: string };
      const household = [...memberMatches, ...data.memberships].find((item) => item.membershipId === membershipId);
      const affectedPerson = household?.people.find((person) => person.userId === subjectUserId);
      const reportedAt = new Date().toISOString();
      const newEvent: EventRow = { eventId: created.eventId, membershipId, memberNumber: household?.memberNumber ?? "-", memberName: created.memberName ?? household?.memberName, householdNameWhenRecorded: created.householdNameWhenRecorded ?? household?.currentHeadName ?? household?.memberName, workspaceName: household?.workspaceName, subjectName: created.subjectName ?? affectedPerson?.name ?? t("EDIR member"), dateOfDeath, description: description.trim() || null, reportedAt, status: memberView ? "PENDING_REVIEW" : "REPORTED" };
      const newCase: BenefitCase = { caseId: created.caseId, eventId: created.eventId, membershipId, memberNumber: newEvent.memberNumber, memberName: newEvent.memberName, workspaceName: household?.workspaceName, subjectName: newEvent.subjectName, benefitType: "DEATH_SUPPORT", eligibilityStatus: "PENDING_REVIEW", status: created.status, openedAt: reportedAt, approval: null, fulfillments: [] };
      const markReported = (memberships: Membership[]) => memberships.map((item) => item.membershipId !== membershipId ? item : {
        ...item,
        people: item.people.map((person) => person.userId === subjectUserId ? { ...person, reported: true } : person),
      });
      setData((current) => ({ ...current, memberships: markReported(current.memberships), events: [newEvent, ...current.events], cases: [newCase, ...current.cases] }));
      setMemberMatches((current) => markReported(current));
      setSelectedMemberKey(membershipId);
      setSelectedEventRowId(created.eventId);
      setEventPage(1);
      setDialog(null); setDateOfDeath(""); setDescription("");
    });
  }
  function submitReview(event: FormEvent) {
    event.preventDefault();
    if (!workspaceId || !selectedPanelEvent || !review) return;
    if (review === "reject" && !rejectReason.trim()) { setError(t("Give the reason for rejecting this report.")); return; }
    setError("");
    startTransition(async () => {
      const result = await manageEdirBenefits(tenantId, workspaceId, "reviewDeathReport", { eventId: selectedPanelEvent.eventId, body: { decision: review === "confirm" ? "CONFIRM" : "REJECT", ...(review === "reject" ? { reason: rejectReason.trim() } : {}) } });
      if (!result.ok) { setError(result.message); return; }
      setReview(null); setRejectReason(""); refresh();
    });
  }
  function submitSupport(event: FormEvent) {
    event.preventDefault();
    if (!workspaceId || !selectedPanelEvent || supportAmountError) return;
    setError("");
    const selectedSupportId = relationshipCustomSupport?.id;
    const parsed = EdirValidation.BenefitSupportCreate.safeParse({ amount: supportPaymentAmount, ...(selectedSupportId ? { customSupportAmountId: selectedSupportId } : {}), paymentMethod: supportPaymentMethod, externalReference: supportReference, ...(supportEvidenceFileId ? { evidenceFileId: supportEvidenceFileId } : {}), note: supportNote });
    if (!parsed.success) { setError(validationMessage(parsed.error.issues)); return; }
    startTransition(async () => {
      const result = await manageEdirBenefits(tenantId, workspaceId, "benefitSupport", { eventId: selectedPanelEvent.eventId, body: parsed.data });
      if (!result.ok) { setError(result.message); return; }
      setDialog(null); setSupportNote(""); setSupportPaymentMethod("CASH"); setSupportReference(""); setSupportEvidenceFileId(undefined); refresh();
    });
  }
  function submitEventAssistance(event: FormEvent) {
    event.preventDefault();
    if (!workspaceId || !selectedPanelEvent || !selectedObligationMembers.size) return;
    const assignments = [...selectedObligationMembers].map((membershipId) => ({ membershipId, role: activityRoles[membershipId] }));
    setError("");
    const parsed = EdirValidation.BenefitAssistanceCreate.safeParse({ assignments, activityType, scheduledDate: activityDate ? new Date(activityDate).toISOString() : "", note: activityNote });
    if (!parsed.success) { setError(validationMessage(parsed.error.issues)); return; }
    startTransition(async () => {
      const result = await manageEdirBenefits(tenantId, workspaceId, "benefitAssistance", { eventId: selectedPanelEvent.eventId, body: parsed.data });
      if (!result.ok) { setError(result.message); return; }
      setDialog(null); setSelectedObligationMembers(new Set()); setActivityRoles({}); setActivityType("COOKING"); setActivityDate(defaultActivityDateTime()); setActivityNote(""); refresh();
    });
  }
  const onMembershipChange = (value: string) => {
    setMembershipId(value);
    const member = [...memberMatches, ...data.memberships].find((item) => item.membershipId === value);
    setSubjectUserId(member?.people.find((person) => !person.reported)?.userId ?? "");
  };

  return <main className="edir-finance-page">
    {showOpenCases && <h2 className="edir-open-cases-title">{t("Open benefit cases")}</h2>}
    <section className="ui-card edir-events-card">
      <div className="edir-members-directory-toolbar"><DirectoryToolbar
        search={eventSearch}
        onSearchChange={(value) => { setEventSearch(value); setEventPage(1); }}
        searchPlaceholder={showOpenCases ? t("Search by member or person affected") : t("Search by member name or number")}
        filters={[{
          id: showOpenCases ? "support-type" : "family-event-count",
          label: showOpenCases ? t("Support type") : t("Family events"),
          value: eventFilter,
          onChange: (value) => { setEventFilter(value); setEventPage(1); },
          allLabel: showOpenCases ? t("All support types") : t("All event counts"),
          options: eventFilterOptions.map((option) => ({ value: option, label: showOpenCases ? detailLabel(option) : option === "PENDING_REVIEW" ? t("Pending review") : option === "ONE" ? t("One event") : t("Multiple events") })),
        }]}
        idPrefix="edir-events-directory"
        action={memberView
          ? <Button disabled={!data.memberships.length} onClick={() => { setError(""); setDescription(""); setDateOfDeath(""); onMembershipChange(data.memberships[0]?.membershipId ?? ""); setDialog("report"); }}>{t("Report a death")}</Button>
          : <Button disabled={!data.memberships.length} onClick={() => { setError(""); setDescription(""); setMemberSearch(""); setMemberSelectionPage(1); setMemberMatches(data.memberships.slice(0, 5)); setMemberMatchCount(data.memberships.length); setDialog("report"); }}>{t("Record member event")}</Button>}
      /></div>
      <section className="edir-finance-section">{showOpenCases ? <><DataTable caption={t("Open benefit cases")}><thead><tr><th>{t("Member")}</th><th>{t("Member number")}</th><th>{t("Person affected")}</th><th>{t("Support type")}</th><th>{t("Opened")}</th><th>{t("Status")}</th></tr></thead><tbody>{pages(filteredOpenCases, eventPage).map((benefitCase) => { const event = benefitCase.eventId ? data.events.find((item) => item.eventId === benefitCase.eventId) : undefined; const key = benefitCase.membershipId ?? event?.membershipId ?? benefitCase.eventId ?? benefitCase.caseId; return <tr key={benefitCase.caseId} aria-selected={selectedPanelEvent?.eventId === benefitCase.eventId} onClick={() => { if (!event) return; setSelectedMemberKey(event.membershipId ?? event.eventId); setSelectedEventRowId(event.eventId); }} onKeyDown={(keyEvent) => { if ((keyEvent.key === "Enter" || keyEvent.key === " ") && event) { keyEvent.preventDefault(); setSelectedMemberKey(event.membershipId ?? event.eventId); setSelectedEventRowId(event.eventId); } }} tabIndex={event ? 0 : undefined} className={event ? "edir-benefit-row" : undefined}><td>{benefitCase.memberName ?? benefitCase.workspaceName ?? t("EDIR member")}</td><td>{benefitCase.memberNumber}</td><td>{benefitCase.subjectName}</td><td>{benefitCase.benefitType.replaceAll("_", " ")}</td><td>{formatEthiopian(benefitCase.openedAt, t.locale)}</td><td>{benefitCase.status.replaceAll("_", " ")}</td></tr>; })}{filteredOpenCases.length === 0 && <tr><td colSpan={6}>{eventSearch ? t("No open cases match your search.") : t("No open benefit cases.")}</td></tr>}</tbody></DataTable><Pagination currentPage={eventPage} totalPages={Math.max(1, Math.ceil(filteredOpenCases.length / pageSize))} totalItems={filteredOpenCases.length} pageSize={pageSize} onPageChange={setEventPage} onPageSizeChange={(size) => { setPageSize(size); setEventPage(1); }} /></> : <><DataTable caption={t("EDIR events by member")}><thead><tr><th>{t("Member")}</th><th>{t("Member number")}</th><th>{t("Family events")}</th><th>{t("Latest event")}</th></tr></thead><tbody>{pages(filteredEventGroups, eventPage).map((group) => { const latest = group.events[0]!; return <tr key={group.key} aria-selected={selectedMemberKey === group.key} onClick={() => { setSelectedMemberKey(group.key); setSelectedEventRowId(null); }} onKeyDown={(keyEvent) => { if (keyEvent.key === "Enter" || keyEvent.key === " ") { keyEvent.preventDefault(); setSelectedMemberKey(group.key); setSelectedEventRowId(null); } }} tabIndex={0} className="edir-benefit-row"><td>{group.memberName}{group.events.some(isPendingReview) && <> <DeathEventStatus status="PENDING_REVIEW" /></>}</td><td>{group.memberNumber}</td><td>{group.events.length}</td><td>{formatEthiopian(latest.reportedAt, t.locale)}</td></tr>; })}{filteredEventGroups.length === 0 && <tr><td colSpan={4}>{eventSearch ? t("No members match your search.") : t("No death events recorded.")}</td></tr>}</tbody></DataTable><Pagination currentPage={eventPage} totalPages={Math.max(1, Math.ceil(filteredEventGroups.length / pageSize))} totalItems={filteredEventGroups.length} pageSize={pageSize} onPageChange={setEventPage} onPageSizeChange={(size) => { setPageSize(size); setEventPage(1); }} /></>}</section>
    </section>
    {selectedGroup && <Dialog title={selectedGroup.memberName} description={`${selectedGroup.memberNumber} - ${t(selectedGroup.events.length === 1 ? "{count} family event" : "{count} family events", { count: selectedGroup.events.length })}`} placement="right" size="wide" onClose={() => { setSelectedMemberKey(null); setSelectedEventRowId(null); }}>
      {selectedPanelEvent && <>
        <section className="edir-selected-event-detail">
          <h3>{selectedPanelEvent.subjectName}</h3>
          <dl className="ui-config-grid platform-workspace-details">
            <div><dt>{t("Date of death")}</dt><dd>{formatEthiopian(selectedPanelEvent.dateOfDeath, t.locale)}</dd></div>
            <div><dt>{t("Reported")}</dt><dd>{formatEthiopian(selectedPanelEvent.reportedAt, t.locale, "dateTime")}</dd></div>
            <div><dt>{t("Status")}</dt><dd><DeathEventStatus status={selectedPanelEvent.status} /></dd></div>
            <div className="platform-workspace-detail-description"><dt>{t("Description")}</dt><dd>{selectedPanelEvent.description || "No description provided."}</dd></div>
          </dl>
          {isPendingReview(selectedPanelEvent) && (memberView
            ? <Notice tone="info">{t("Your report is waiting for the EDIR administrator to review it.")}</Notice>
            : <div className="edir-death-review">
              <Notice tone="info">{t("A member reported this death. Confirm it to mark the person deceased and send the Tirumba notice, or reject it with a reason. Support and activities can be recorded after it is confirmed.")}</Notice>
              <div className="edir-event-action-buttons"><Button disabled={busy} onClick={() => { setError(""); setReview("confirm"); }}>{t("Confirm report")}</Button><Button variant="secondary" disabled={busy} onClick={() => { setError(""); setRejectReason(""); setReview("reject"); }}>{t("Reject report")}</Button></div>
            </div>)}
          {isRejected(selectedPanelEvent) && <Notice tone="info">{t("This death report was not accepted.")}</Notice>}
          <h4>{t("Support cases")}</h4>
          {!memberView && !isPendingReview(selectedPanelEvent) && !isRejected(selectedPanelEvent) && <div className="edir-event-action-buttons"><Button disabled={busy || supportAlreadyRecorded || (!selectedSupportCase && !hasAnyConfiguredSupportAmount)} onClick={() => { setError(""); setSupportNote(""); setSupportPaymentAmount((selectedSupportCase ? supportRemainingAmount : Number(configuredSupportAmount)).toString()); setSupportPaymentMethod("CASH"); setSupportReference(""); setSupportEvidenceFileId(undefined); setDialog("support"); }}>{supportAlreadyRecorded ? t("Support paid") : selectedSupportCase ? t("Record next payment") : t("Support")}</Button><Button variant="secondary" onClick={() => { setError(""); setMemberSearch(""); setMemberSelectionPage(1); setMemberMatches(initial.memberships.slice(0, 5)); setMemberMatchCount(initial.memberships.length); setSelectedObligationMembers(new Set()); setActivityRoles({}); setActivityDate(defaultActivityDateTime()); setDialog("obligation"); }}>{t("Assign obligation")}</Button></div>}
          {selectedPanelCases.length === 0 ? <p>{t("No support case is linked to this event.")}</p> : selectedPanelCases.map((item) => <article className="edir-event-support-case-details" key={item.caseId}>
            <strong>{item.benefitType.replaceAll("_", " ")}</strong>
            <dl className="ui-config-grid platform-workspace-details">
              {item.approval?.amount && <div><dt>{t("Approved support")}</dt><dd>{item.approval.amount} {item.approval.currency}</dd></div>}
              {item.approval?.amount && (() => {
                // The member view carries the payments but not the totals: derive both from the payments.
                const paid = item.paidAmount ?? item.fulfillments.reduce((total, payment) => total + Number(payment.amount ?? 0), 0).toFixed(2);
                const remaining = item.remainingAmount ?? Math.max(0, Number(item.approval.amount) - Number(paid)).toFixed(2);
                return <>
                  <div><dt>{t("Paid to date")}</dt><dd>{paid} {item.approval.currency}</dd></div>
                  <div><dt>{t("Remaining amount")}</dt><dd>{remaining} {item.approval.currency}</dd></div>
                </>;
              })()}
              {item.approval?.note && <div><dt>{t(item.approval.decision === "REJECTED" ? "Reason not accepted" : "Support note")}</dt><dd>{item.approval.note}</dd></div>}
            </dl>
            <PaymentHistory tenantId={tenantId} payments={item.fulfillments.map((fulfillment) => ({
              amount: fulfillment.amount,
              currency: fulfillment.currency,
              date: fulfillment.date,
              method: fulfillment.paymentMethod ?? fulfillment.type,
              reference: fulfillment.reference,
              evidence: fulfillment.evidence ? [fulfillment.evidence] : [],
            }))} />
          </article>)}
          {selectedPanelAssistance.length > 0 && <><h4>{t("Assigned activities")}</h4><DataTable caption={t("Members assigned to help with this event")}><thead><tr><th>{t("Member")}</th><th>{t("Role")}</th><th>{t("Activity")}</th><th>{t("Date and time")}</th><th>{t("Note")}</th></tr></thead><tbody>{selectedPanelAssistance.map((item) => <tr key={item.assignmentId}><td>#{item.memberNumber} {item.memberName}</td><td>{item.assignmentRole === "COORDINATOR" ? t("Coordinator") : item.coordinatorName ? `Member  -  ${item.coordinatorName}` : t("Member")}</td><td>{item.activityType.replaceAll("_", " ").toLowerCase()}</td><td>{item.scheduledDate ? formatEthiopian(item.scheduledDate, t.locale, "dateTime") : "-"}</td><td>{item.note || "-"}</td></tr>)}</tbody></DataTable></>}
        </section>
        <section className="edir-household-events-table">
          <h4>{t("Family events")}</h4>
          <DataTable caption={`${selectedGroup.memberName} family events`}>
            <thead><tr><th>{t("Person affected")}</th><th>{t("Household name when recorded")}</th><th>{t("Date of death")}</th><th>{t("Reported")}</th><th>{t("Status")}</th><th>{t("Support cases")}</th></tr></thead>
            <tbody>{selectedGroup.events.map((event) => {
              const linkedCases = data.cases.filter((item) => item.eventId === event.eventId).length;
              return <tr key={event.eventId} aria-selected={selectedPanelEvent.eventId === event.eventId} tabIndex={0} className="edir-benefit-row" onClick={() => setSelectedEventRowId(event.eventId)} onKeyDown={(keyEvent) => { if (keyEvent.key === "Enter" || keyEvent.key === " ") { keyEvent.preventDefault(); setSelectedEventRowId(event.eventId); } }}>
                <td>{event.subjectName}</td><td>{event.householdNameWhenRecorded ?? event.memberName ?? "-"}</td><td>{formatEthiopian(event.dateOfDeath, t.locale)}</td><td>{formatEthiopian(event.reportedAt, t.locale)}</td><td><DeathEventStatus status={event.status} /></td><td>{linkedCases}</td>
              </tr>;
            })}</tbody>
          </DataTable>
        </section>
      </>}
    </Dialog>}
    {dialog === "report" && <Dialog title={memberView ? t("Report a death") : t("Record member event")} size="wide" busy={busy} onClose={() => setDialog(null)}><form className="ui-form" onSubmit={submitReport}>{memberView ? <label>{t("EDIR membership")}<Select required value={membershipId} onChange={(e) => onMembershipChange(e.target.value)}>{data.memberships.map((item) => <option key={item.membershipId} value={item.membershipId}>{item.workspaceName}  -  {item.memberNumber}</option>)}</Select></label> : <section className="edir-event-member-picker"><label htmlFor="edir-event-member-search">{t("Search members")}</label><Input id="edir-event-member-search" type="search" placeholder={t("Search by member name or number")} value={memberSearch} onChange={(e) => { setMemberSearch(e.target.value); setMemberSelectionPage(1); }} /><DataTable caption={t("Choose an EDIR member")}><thead><tr><th>{t("Member number")}</th><th>{t("Member name")}</th></tr></thead><tbody>{memberMatches.map((item) => <tr key={item.membershipId} className="edir-benefit-row" aria-selected={membershipId === item.membershipId} onClick={() => onMembershipChange(item.membershipId)} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onMembershipChange(item.membershipId); } }}><td>{item.memberNumber}</td><td>{item.memberName}{item.currentHeadName && <small className="edir-event-current-head">{t("Current head")}: {item.currentHeadName}</small>}</td></tr>)}{memberMatches.length === 0 && <tr><td colSpan={2}>{memberSearchLoading ? t("Searching members...") : t("No matching members.")}</td></tr>}</tbody></DataTable>{memberSearchError && <p role="alert" className="ui-form-error">{memberSearchError}</p>}<Pagination currentPage={memberSelectionPage} totalPages={Math.max(1, Math.ceil(memberMatchCount / 5))} totalItems={memberMatchCount} pageSize={5} pageSizeOptions={[5]} onPageChange={setMemberSelectionPage} onPageSizeChange={() => setMemberSelectionPage(1)} /></section>}<label>{t("Person affected")}<Select required value={subjectUserId} onChange={(e) => setSubjectUserId(e.target.value)}>{people.map((person) => <option key={person.userId} value={person.userId} disabled={person.reported}>{person.name} ({person.relationship.replaceAll("_", " ")}){person.reported ? `  -  ${t("reported")}` : ""}</option>)}</Select></label><label>{t("Date of death")}<Input required type="date" max={addisCalendarDate()} value={dateOfDeath} onChange={(e) => setDateOfDeath(e.target.value)} /></label><label>Description (optional)<textarea rows={4} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("Add relevant details about the event.")} /></label><small>{description.length}/2,000 characters</small>{error && <p role="alert" className="ui-form-error">{error}</p>}<div className="ui-dialog-footer"><Button type="button" variant="secondary" onClick={() => setDialog(null)}>{t("Cancel")}</Button><Button type="submit" disabled={busy || !membershipId || !subjectUserId}>{busy ? t("Submitting...") : memberView ? t("Submit report") : t("Record event and send Tirumba")}</Button></div></form></Dialog>}
    {review && selectedPanelEvent && <Dialog
      title={review === "confirm" ? t("Confirm death report") : t("Reject death report")}
      description={review === "confirm"
        ? t("{name} will be marked deceased and the Tirumba notice will be sent to all active members.", { name: selectedPanelEvent.subjectName })
        : t("The household will be told the report was not accepted, with your reason.")}
      busy={busy} onClose={() => !busy && setReview(null)}>
      <form className="ui-form" onSubmit={submitReview}>
        {error && <Notice tone="error">{error}</Notice>}
        {review === "reject" && <><label>{t("Reason")}<textarea rows={3} maxLength={500} required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder={t("Explain why the report is not accepted.")} /></label><small>{rejectReason.length}/500</small></>}
        <div className="ui-dialog-footer"><Button type="button" variant="secondary" disabled={busy} onClick={() => setReview(null)}>{t("Cancel")}</Button><Button type="submit" disabled={busy || (review === "reject" && !rejectReason.trim())}>{busy ? t("Submitting...") : review === "confirm" ? t("Confirm and send Tirumba") : t("Reject report")}</Button></div>
      </form>
    </Dialog>}
    {dialog === "support" && selectedPanelEvent && <Dialog title={t("Record support payment for {name}", { name: selectedPanelEvent.subjectName })} description={t("Support total {total} · Remaining {remaining}", { total: detailAmount(supportTotalAmount, "ETB"), remaining: detailAmount(supportRemainingAmount.toFixed(2), "ETB") })} busy={busy} onClose={() => !busy && setDialog(null)}><form className="ui-form" onSubmit={submitSupport}><Field id="edir-support-type" label={t("Support type")}><Input id="edir-support-type" value={`${relationshipSupportLabel} support`} readOnly /></Field><label>Payment amount (ETB)<Input required min="0.01" step="0.01" type="number" value={supportPaymentAmount} aria-invalid={!!supportAmountError} aria-describedby={supportAmountError ? "edir-support-amount-error" : undefined} onChange={(event) => setSupportPaymentAmount(event.target.value)} />{supportAmountError && <p className="ui-field-error" id="edir-support-amount-error" role="alert">{supportAmountError}</p>}</label><label>{t("Payment method")}<Select value={supportPaymentMethod} onChange={(e) => { setSupportPaymentMethod(e.target.value); setSupportReference(""); setSupportEvidenceFileId(undefined); }}>{paymentMethodOptions.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}</Select></label>{isTransfer(supportPaymentMethod) && <><label>Transaction ID (optional)<Input maxLength={200} value={supportReference} onChange={(e) => setSupportReference(e.target.value)} /></label><EvidenceUpload id="edir-support-evidence" tenantId={tenantId} label={t("Transaction document")} hint={evidenceHint(supportPaymentMethod)} value={supportEvidenceFileId} onChange={(fileId) => setSupportEvidenceFileId(fileId)} disabled={busy} preview /></>}<label>{t("Note")}<textarea rows={3} maxLength={1000} value={supportNote} onChange={(e) => setSupportNote(e.target.value)} /></label>{error && <p role="alert" className="ui-form-error">{error}</p>}<div className="ui-dialog-footer"><Button type="button" variant="secondary" onClick={() => setDialog(null)}>{t("Cancel")}</Button><Button type="submit" disabled={busy || !supportPaymentAmount || supportRemainingAmount <= 0 || !!supportAmountError}>{busy ? t("Saving...") : t("Record payment")}</Button></div></form></Dialog>}
    {dialog === "obligation" && selectedPanelEvent && <Dialog title={t("Assign member activities")} description={t("Choose members to help the household of {subjectName}. The affected household is excluded.", { subjectName: selectedPanelEvent.subjectName })} size="wide" className="edir-event-assistance-dialog" busy={busy} onClose={() => !busy && setDialog(null)}><form className="ui-form" onSubmit={submitEventAssistance}><div className="edir-event-assistance-schedule"><label>{t("Activity")}<Select required value={activityType} onChange={(e) => setActivityType(e.target.value)}><option value="COOKING">{t("Cooking")}</option><option value="SERVING">{t("Serving")}</option><option value="CLEANUP">{t("Cleanup")}</option><option value="TRANSPORT">{t("Transportation")}</option><option value="SETUP">{t("Setup")}</option><option value="OTHER">{t("Other")}</option></Select></label><label>{t("Activity date and time")}<Input required type="datetime-local" min={localActivityDateTimeNow()} value={activityDate} onChange={(e) => setActivityDate(e.target.value)} /></label></div>{activityType === "OTHER" && <label>{t("Describe activity")}<Input required maxLength={500} value={activityNote} onChange={(e) => setActivityNote(e.target.value)} /></label>}<div className="edir-event-member-picker"><label htmlFor="event-obligation-search">{t("Search members")}</label><Input id="event-obligation-search" type="search" placeholder={t("Search by member name or number")} value={memberSearch} onChange={(e) => { setMemberSearch(e.target.value); setMemberSelectionPage(1); }} /><DataTable caption={t("Select members for event activities")}><thead><tr><th>{t("Select")}</th><th>{t("Member number")}</th><th>{t("Member name")}</th><th>{t("Role")}</th></tr></thead><tbody>{assignableMembers.map((item) => <tr key={item.membershipId}><td><input type="checkbox" aria-label={`Assign ${item.memberName}`} checked={selectedObligationMembers.has(item.membershipId)} onChange={(e) => setSelectedObligationMembers((current) => { const next = new Set(current); if (e.target.checked) next.add(item.membershipId); else next.delete(item.membershipId); return next; })} /></td><td>{item.memberNumber}</td><td>{item.memberName}</td><td><fieldset className="edir-event-role-selector" aria-label={t("Role for {memberName}", { memberName: item.memberName })}><label><input type="radio" name={`activity-role-${item.membershipId}`} value="MEMBER" checked={activityRoles[item.membershipId] === "MEMBER"} onChange={() => setActivityRoles((current) => ({ ...current, [item.membershipId]: "MEMBER" }))} /><span>{t("Member")}</span></label><label><input type="radio" name={`activity-role-${item.membershipId}`} value="COORDINATOR" checked={activityRoles[item.membershipId] === "COORDINATOR"} onChange={() => setActivityRoles((current) => ({ ...current, [item.membershipId]: "COORDINATOR" }))} /><span>{t("Coordinator")}</span></label></fieldset></td></tr>)}{assignableMembers.length === 0 && <tr><td colSpan={4}>{memberSearchLoading ? t("Searching members...") : t("No eligible members found.")}</td></tr>}</tbody></DataTable>{memberSearchError && <p role="alert" className="ui-form-error">{memberSearchError}</p>}<Pagination currentPage={memberSelectionPage} totalPages={Math.max(1, Math.ceil(memberMatchCount / 5))} totalItems={memberMatchCount} pageSize={5} pageSizeOptions={[5]} onPageChange={setMemberSelectionPage} onPageSizeChange={() => setMemberSelectionPage(1)} /></div>{activityType !== "OTHER" && <label className="edir-event-assistance-note">Activity note (optional)<textarea rows={4} maxLength={500} value={activityNote} onChange={(e) => setActivityNote(e.target.value)} /></label>}{error && <p role="alert" className="ui-form-error">{error}</p>}<div className="ui-dialog-footer"><Button type="button" variant="secondary" onClick={() => setDialog(null)}>{t("Cancel")}</Button><Button type="submit" disabled={busy || !selectedObligationMembers.size || Array.from(selectedObligationMembers).some((id) => !activityRoles[id])}>{busy ? t("Assigning...") : t("Assign activity")}</Button></div></form></Dialog>}
  </main>;
}
