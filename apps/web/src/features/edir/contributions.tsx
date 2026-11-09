"use client";
import { Fragment, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, DataTable, EmptyState, EvidenceUpload, Field, Input, Notice, Pagination, SectionCard, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { evidenceHint, isTransfer, paymentMethodLabel, paymentMethodOptions } from "../../lib/payment-methods";
import { edirAction } from "./actions";

type Interval = "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
type Member = { membershipId: string; memberNumber: string; memberName: string };
type Payment = { amount: string; paidAt: string; method: string; reference: string | null };
type Obligation = { obligationId: string; batchId?: string | null; scheduleId?: string | null; scheduleInterval?: Interval | null; membershipId: string; memberNumber: string; memberName: string; workspaceName?: string; type: string; reason: string | null; periodStart: string | null; periodEnd: string | null; dueDate: string; createdAt?: string; amount: string; allocatedAmount: string; paidAmount?: string; outstandingAmount: string; currency: string; status: string; payments: Payment[] };
type PaymentRequest = { requestId: string; obligationId: string; membershipId?: string; memberNumber?: string; memberName?: string; workspaceName?: string; type: string; amount: string; currency: string; paymentMethod: string; paidAt: string; externalReference: string | null; memberNote: string | null; status: string; submittedAt: string; reviewNote: string | null };
type FinancePage = { schedule: { version: number; amount: string; currency: string; interval: Interval; effectiveFrom: string; firstDueDate?: string } | null; schedules?: { workspaceId: string; workspaceName: string; amount: string; currency: string; interval: Interval; effectiveFrom: string; firstDueDate?: string }[]; members: Member[]; obligations: Obligation[]; paymentRequests?: PaymentRequest[]; generatedCount?: number };
const intervalLabel: Record<Interval, string> = { WEEKLY: "Weekly", MONTHLY: "Monthly", QUARTERLY: "Quarterly", YEARLY: "Yearly" };
const typeLabel: Record<string, string> = { REGULAR_CONTRIBUTION: "Regular contribution", PENALTY: "Penalty", ACCIDENT: "Accident-related", DONATION: "Donation", EVENT: "Event", OTHER: "Other" };
function localToday() { return new Date().toISOString().slice(0, 10); }
function formatETB(value: string) {
  const amount = Number(value);
  return `ETB ${Number.isFinite(amount) ? new Intl.NumberFormat("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount) : value}`;
}
function nextDate(value: string) { const date = new Date(`${value}T00:00:00.000Z`); date.setUTCDate(date.getUTCDate() + 1); return date.toISOString().slice(0, 10); }
function advanceScheduleDate(value: string, interval: Interval) {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (interval === "WEEKLY") { date.setUTCDate(date.getUTCDate() + 7); return date.toISOString().slice(0, 10); }
  const monthStep = interval === "MONTHLY" ? 1 : interval === "QUARTERLY" ? 3 : 12;
  const absoluteMonth = date.getUTCFullYear() * 12 + date.getUTCMonth() + monthStep;
  const year = Math.floor(absoluteMonth / 12), month = absoluteMonth % 12;
  const day = Math.min(date.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}
function nextScheduledDate(firstDate: string, interval: Interval, today: string) {
  let date = firstDate;
  while (date <= today) date = advanceScheduleDate(date, interval);
  return date;
}
function paidDate(item: Obligation) {
  const latestPayment = item.payments.reduce((latest, payment) => payment.paidAt > latest ? payment.paidAt : latest, "");
  return latestPayment ? formatDate(latestPayment) : "—";
}

export function EdirContributions({ tenantId, workspaceId, memberView, canConfigureSchedule, canRecordContributions, initial, loadError, view = "contributions" }: { tenantId: string; workspaceId?: string; memberView: boolean; canConfigureSchedule: boolean; canRecordContributions: boolean; initial: FinancePage; loadError: boolean; view?: "contributions" | "obligations" }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [dialog, setDialog] = useState<"schedule" | "obligation" | "payment" | "member-payment-request" | "payment-request-detail" | "review-payment-request" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(loadError ? "We couldn't load the EDIR financial register. Refresh and try again." : "");
  const [notice, setNotice] = useState(initial.generatedCount ? `${initial.generatedCount} scheduled contribution obligation${initial.generatedCount === 1 ? " was" : "s were"} generated.` : "");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [collectedDateFilter, setCollectedDateFilter] = useState("ALL");
  const [obligationTypeFilter, setObligationTypeFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [paymentRequestPage, setPaymentRequestPage] = useState(1);
  const [paymentRequestPageSize, setPaymentRequestPageSize] = useState(10);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [evidenceFileId, setEvidenceFileId] = useState<string | undefined>();
  const [requestEvidenceFileId, setRequestEvidenceFileId] = useState<string | undefined>();
  const [paymentObligationId, setPaymentObligationId] = useState("");
  const [requestPaymentMethod, setRequestPaymentMethod] = useState("CASH");
  const [requestObligationId, setRequestObligationId] = useState("");
  const [selectedObligation, setSelectedObligation] = useState<Obligation | null>(null);
  const [expandedObligationCategory, setExpandedObligationCategory] = useState<string | null>(null);
  const [expandedContributionCategory, setExpandedContributionCategory] = useState<string | null>(null);
  const [categoryMemberSearch, setCategoryMemberSearch] = useState("");
  const [categoryMemberStatus, setCategoryMemberStatus] = useState("ALL");
  const [categoryMemberPage, setCategoryMemberPage] = useState(1);
  const [categoryMemberPageSize, setCategoryMemberPageSize] = useState(10);
  const [selectedPaymentRequest, setSelectedPaymentRequest] = useState<PaymentRequest | null>(null);
  const [paymentRequestNote, setPaymentRequestNote] = useState("");
  const [selectedMemberships, setSelectedMemberships] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [memberPage, setMemberPage] = useState(1);
  const memberPageSize = 5;
  useEffect(() => { setData(initial); }, [initial]);

  const pageObligations = data.obligations.filter((item) => view === "contributions" ? item.type === "REGULAR_CONTRIBUTION" : item.type !== "REGULAR_CONTRIBUTION");
  const collectedDateOptions = useMemo(() => {
    const dates = new Map<string, string>();
    for (const item of pageObligations) {
      dates.set(item.dueDate, formatDate(item.dueDate));
    }
    return [...dates.entries()].sort(([first], [second]) => first.localeCompare(second));
  }, [pageObligations]);
  const selectedMembershipSet = useMemo(() => new Set(selectedMemberships), [selectedMemberships]);
  const filtered = useMemo(() => pageObligations.filter((item) => {
    const text = `${item.memberName} ${item.memberNumber} ${item.workspaceName ?? ""} ${typeLabel[item.type] ?? item.type} ${item.reason ?? ""} ${item.periodStart ?? ""} ${item.periodEnd ?? ""}`.toLowerCase();
    const unpaid = Number(item.outstandingAmount) > 0;
    const collectedDate = item.dueDate;
    const matchesBalance = view === "obligations" || (!memberView && view === "contributions")
      ? true
      : statusFilter === "ALL" || (statusFilter === "UNPAID" ? unpaid : !unpaid);
    const matchesCollectedDate = view !== "contributions" || memberView || collectedDateFilter === "ALL" || collectedDate === collectedDateFilter;
    const matchesType = view !== "obligations" || obligationTypeFilter === "ALL" || item.type === obligationTypeFilter;
    const matchesSearch = !search || text.includes(search.toLowerCase());
    return (view === "contributions" && !memberView ? true : matchesSearch) && matchesBalance && matchesCollectedDate && matchesType;
  }), [pageObligations, search, statusFilter, collectedDateFilter, obligationTypeFilter, view, memberView]);
  const obligationCategories = useMemo(() => {
    const categories = new Map<string, { id: string; type: string; reason: string | null; createdAt: string; dueDate: string; amount: string; members: Obligation[] }>();
    for (const item of filtered) {
      // Older one-time obligations predate batch IDs. Rows created together share
      // these fields and the database transaction timestamp, so retain them as a
      // single category when loading those existing records.
      const legacyCreatedAt = item.createdAt ? new Date(item.createdAt) : null;
      if (legacyCreatedAt) legacyCreatedAt.setUTCMilliseconds(0);
      const legacyBatch = legacyCreatedAt
        ? JSON.stringify([item.type, item.reason, item.dueDate, item.amount, legacyCreatedAt.toISOString()])
        : item.obligationId;
      const id = item.batchId ?? `legacy:${legacyBatch}`;
      const category = categories.get(id) ?? { id, type: item.type, reason: item.reason, createdAt: item.createdAt ?? item.dueDate, dueDate: item.dueDate, amount: item.amount, members: [] };
      category.members.push(item);
      categories.set(id, category);
    }
    return [...categories.values()];
  }, [filtered]);
  const contributionCategories = useMemo(() => {
    const categories = new Map<string, { id: string; interval: Interval | null; periodStart: string | null; periodEnd: string | null; dueDate: string; amount: string; members: Obligation[] }>();
    for (const item of filtered) {
      const id = item.periodStart && item.periodEnd
        ? JSON.stringify([item.periodStart, item.periodEnd])
        : item.obligationId;
      const category = categories.get(id) ?? { id, interval: item.scheduleInterval ?? null, periodStart: item.periodStart, periodEnd: item.periodEnd, dueDate: item.dueDate, amount: item.amount, members: [] };
      category.members.push(item);
      categories.set(id, category);
    }
    return [...categories.values()];
  }, [filtered]);
  const totalItems = !memberView && view === "obligations" ? obligationCategories.length : !memberView && view === "contributions" ? contributionCategories.length : filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const visibleCategories = obligationCategories.slice((page - 1) * pageSize, page * pageSize);
  const visibleContributionCategories = contributionCategories.slice((page - 1) * pageSize, page * pageSize);
  const openObligations = pageObligations.filter((item) => Number(item.outstandingAmount) > 0);
  const paymentObligation = openObligations.find((item) => item.obligationId === paymentObligationId) ?? null;
  const paymentRequests = data.paymentRequests ?? [];
  const pendingRequestAmounts = useMemo(() => {
    const amounts = new Map<string, number>();
    for (const request of paymentRequests) if (request.status === "PENDING") amounts.set(request.obligationId, (amounts.get(request.obligationId) ?? 0) + Number(request.amount));
    return amounts;
  }, [paymentRequests]);
  const requestableObligations = openObligations.filter((item) => Number(item.outstandingAmount) - (pendingRequestAmounts.get(item.obligationId) ?? 0) > 0);
  const requestObligation = requestableObligations.find((item) => item.obligationId === requestObligationId) ?? null;
  const pagePaymentRequests = paymentRequests.filter((request) => request.status !== "APPROVED" && (view === "contributions" ? request.type === "REGULAR_CONTRIBUTION" : request.type !== "REGULAR_CONTRIBUTION"));
  const paymentRequestTotalPages = Math.max(1, Math.ceil(pagePaymentRequests.length / paymentRequestPageSize));
  const currentPaymentRequestPage = Math.min(paymentRequestPage, paymentRequestTotalPages);
  const visiblePaymentRequests = pagePaymentRequests.slice((currentPaymentRequestPage - 1) * paymentRequestPageSize, currentPaymentRequestPage * paymentRequestPageSize);
  const matchingMembers = useMemo(() => {
    const query = memberSearch.trim().toLocaleLowerCase();
    return data.members.filter((member) => {
      const matchesQuery = !query || `${member.memberName} ${member.memberNumber}`.toLocaleLowerCase().includes(query);
      return matchesQuery;
    });
  }, [data.members, memberSearch]);
  const memberPages = Math.max(1, Math.ceil(matchingMembers.length / memberPageSize));
  const visibleMembers = matchingMembers.slice((memberPage - 1) * memberPageSize, memberPage * memberPageSize);
  const scheduleEffectiveDate = data.schedule?.effectiveFrom && data.schedule.effectiveFrom > localToday() ? data.schedule.effectiveFrom : localToday();
  const scheduleFirstDueMin = data.schedule && scheduleEffectiveDate === localToday() ? nextDate(localToday()) : scheduleEffectiveDate;
  const scheduleFirstDueDate = data.schedule
    ? data.schedule.firstDueDate && data.schedule.firstDueDate >= scheduleEffectiveDate
      ? data.schedule.firstDueDate
      : nextScheduledDate(data.schedule.firstDueDate ?? scheduleEffectiveDate, data.schedule.interval, localToday())
    : scheduleEffectiveDate;
  const visibleSchedules = memberView ? data.schedules ?? [] : data.schedule ? [{ ...data.schedule, workspaceName: "" }] : [];

  async function configureSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || busy) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await edirAction(tenantId, "configureContributionSchedule", workspaceId, {
        amount: String(values.get("amount")), currency: String(values.get("currency")), interval: String(values.get("interval")), effectiveFrom: String(values.get("effectiveFrom")), firstDueDate: String(values.get("firstDueDate")),
      });
      if (!result.ok) { setError(result.message); return; }
      const saved = result.value as FinancePage["schedule"];
      if (saved) setData((current) => ({ ...current, schedule: saved }));
      setDialog(null);
      setNotice("Recurring contribution schedule saved. Its due obligations will be created automatically as collection dates arrive.");
      router.refresh();
    } catch { setError("We couldn't save the contribution schedule. Try again."); }
    finally { setBusy(false); }
  }

  async function createObligation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || busy) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    setBusy(true); setError(""); setNotice("");
    try {
      if (!selectedMemberships.length) { setError("Select at least one active member."); return; }
      const result = await edirAction(tenantId, "createObligation", workspaceId, {
        membershipIds: selectedMemberships, type: String(values.get("type")), reason: String(values.get("reason")), amount: String(values.get("amount")), dueDate: String(values.get("dueDate")),
      });
      if (!result.ok) { setError(result.message); return; }
      setDialog(null); setNotice(`One-time obligation recorded for ${selectedMemberships.length} member${selectedMemberships.length === 1 ? "" : "s"}.`); router.refresh();
    } catch { setError("We couldn't record this obligation. Try again."); }
    finally { setBusy(false); }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || busy) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const obligationId = String(values.get("obligationId"));
    const selected = openObligations.find((item) => item.obligationId === obligationId);
    if (!selected) { setError("Choose an obligation with an outstanding balance."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const paidAtValue = String(values.get("paidAt"));
      const result = await edirAction(tenantId, "recordContribution", workspaceId, {
        membershipId: selected.membershipId, obligationId, amount: String(values.get("amount")), currency: selected.currency,
        paymentMethod, paidAt: new Date(paidAtValue).toISOString(), externalReference: String(values.get("externalReference") ?? "").trim(),
        ...(evidenceFileId ? { evidenceFileId } : {}),
      });
      if (!result.ok) { setError(result.message); return; }
      setDialog(null); setPaymentObligationId(""); setNotice("Contribution payment recorded and allocated to the selected obligation."); router.refresh();
    } catch { setError("We couldn't record this contribution. Try again."); }
    finally { setBusy(false); }
  }

  async function submitMemberPaymentRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/payment-requests`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          obligationId: String(values.get("obligationId")), amount: String(values.get("amount")),
          paymentMethod: requestPaymentMethod, paidAt: new Date(String(values.get("paidAt"))).toISOString(),
          externalReference: String(values.get("externalReference") ?? "").trim(), memberNote: String(values.get("memberNote") ?? "").trim(),
          ...(requestEvidenceFileId ? { evidenceFileId: requestEvidenceFileId } : {}),
        }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(result?.message || "Your payment request could not be submitted.");
      }
      setDialog(null); setNotice("Payment request sent to your EDIR administrator for review."); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Your payment request could not be submitted."); }
    finally { setBusy(false); }
  }

  async function reviewMemberPaymentRequest(decision: "APPROVED" | "REJECTED") {
    if (!workspaceId || !selectedPaymentRequest || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await edirAction(tenantId, "reviewPaymentRequest", workspaceId, {
        requestId: selectedPaymentRequest.requestId,
        body: { decision, reviewNote: paymentRequestNote.trim() },
      });
      if (!result.ok) { setError(result.message); return; }
      setDialog(null); setSelectedPaymentRequest(null); setPaymentRequestNote("");
      setNotice(decision === "APPROVED" ? "Payment request approved and recorded." : "Payment request rejected.");
      router.refresh();
    } catch { setError("We couldn't review this payment request. Try again."); }
    finally { setBusy(false); }
  }

  function renderObligationRow(item: Obligation, grouped = false) {
    const selected = selectedObligation?.obligationId === item.obligationId;
    return <tr key={item.obligationId} className="edir-finance-selectable-row" role="button" tabIndex={0} aria-label={`View ${typeLabel[item.type] ?? item.type} details`} aria-expanded={selected} onClick={() => setSelectedObligation(item)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedObligation(item); } }}>
      {!memberView && <td className="edir-finance-member-cell"><strong>#{item.memberNumber}</strong><span>{item.memberName}</span></td>}
      {memberView && <td>{item.workspaceName}</td>}
      {!grouped && <><td><strong>{typeLabel[item.type] ?? item.type}</strong></td><td>{formatDate(item.dueDate)}</td></>}<td>{formatETB(item.amount)}</td><td>{paidDate(item)}</td>
      <td><span className={`edir-finance-status ${Number(item.outstandingAmount) > 0 ? "is-open" : "is-paid"}`}>{Number(item.outstandingAmount) > 0 ? "Unpaid" : "Paid"}</span></td>
    </tr>;
  }

  return <div className="edir-finance-page" aria-busy={busy}>
    {!memberView && view === "contributions" && canConfigureSchedule && !data.schedule && <div className="ui-actions" style={{ justifyContent: "flex-end" }}>
      <Button type="button" variant="secondary" onClick={() => setDialog("schedule")}>Configure recurring contributions</Button>
    </div>}
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success" onDismiss={() => setNotice("")}>{notice}</Notice>}
    {view === "contributions" && <div className="edir-finance-summary">
      {visibleSchedules.map((schedule) => <SectionCard key={`${schedule.workspaceName}:${schedule.effectiveFrom}`} title={memberView ? `${schedule.workspaceName} · ${intervalLabel[schedule.interval]} contribution` : `${intervalLabel[schedule.interval]} contribution`} actions={!memberView && canConfigureSchedule && <Button type="button" variant="secondary" onClick={() => setDialog("schedule")}>Edit contribution schedule</Button>}><strong>{formatETB(schedule.amount)}</strong><p className="ui-muted">Effective {formatDate(schedule.effectiveFrom)}{schedule.firstDueDate ? ` · First due ${formatDate(schedule.firstDueDate)}` : ""}</p></SectionCard>)}
    </div>}
    {dialog === "schedule" && <Dialog title="Recurring member contributions" description="Set the contribution amount and how often it is collected. The system creates an obligation for each active member when a collection date arrives." busy={busy} onClose={() => !busy && setDialog(null)} size="wide"><form key={`schedule-${data.schedule?.version ?? 0}`} className="edir-finance-schedule" onSubmit={configureSchedule}>
        <Field id="edir-contribution-amount" label="Contribution amount (ETB)" required><Input id="edir-contribution-amount" name="amount" required inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,4})?" defaultValue={data.schedule?.amount ?? ""} placeholder="For example, 250" /></Field>
        <input type="hidden" name="currency" value="ETB" />
        <Field id="edir-contribution-interval" label="Collection interval" required><Select id="edir-contribution-interval" name="interval" defaultValue={data.schedule?.interval ?? "MONTHLY"}><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option><option value="QUARTERLY">Quarterly</option><option value="YEARLY">Yearly</option></Select></Field>
        <Field id="edir-contribution-effective" label="Effective from" required><Input id="edir-contribution-effective" name="effectiveFrom" type="date" required min={localToday()} defaultValue={scheduleEffectiveDate} /></Field>
        <Field id="edir-contribution-first-due" label="First payment due" required><Input id="edir-contribution-first-due" name="firstDueDate" type="date" required min={scheduleFirstDueMin} defaultValue={scheduleFirstDueDate} /></Field>
        <div className="edir-finance-schedule-action"><Button type="submit" disabled={busy}>{busy ? "Saving…" : data.schedule ? "Update schedule" : "Set contribution schedule"}</Button></div>
      </form></Dialog>}
      <SectionCard title={view === "contributions" ? "Contribution register" : "Obligation register"} description={view === "contributions" ? "Scheduled contribution periods and payments." : "One-time charges and payment history."} actions={view === "obligations" && !memberView && canRecordContributions && <Button type="button" variant="secondary" disabled={!data.members.length} onClick={() => { setSelectedMemberships(data.members.map((member) => member.membershipId)); setDialog("obligation"); }}>Add one-time obligation</Button>}>
      {pageObligations.length === 0 ? <EmptyState title={view === "contributions" ? "No contributions recorded" : "No obligations recorded"}>{view === "contributions" ? "Scheduled contributions will appear as collection dates arrive." : "No one-time obligations have been recorded."}</EmptyState> : <>
        <div className="edir-finance-filters">{view === "contributions" && !memberView ? <Field id="edir-contribution-collected-date-filter" label="Collected date"><Select id="edir-contribution-collected-date-filter" value={collectedDateFilter} onChange={(event) => { setCollectedDateFilter(event.target.value); setPage(1); }}><option value="ALL">All collected dates</option>{collectedDateOptions.map(([date, label]) => <option key={date} value={date}>{label}</option>)}</Select></Field> : <><Field id="edir-finance-search" label="Search"><Input id="edir-finance-search" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder={view === "obligations" ? "Obligation type, reason, or member" : "Member, type, or reason"} /></Field>{view === "obligations" ? <Field id="edir-obligation-type-filter" label="Obligation type"><Select id="edir-obligation-type-filter" value={obligationTypeFilter} onChange={(event) => { setObligationTypeFilter(event.target.value); setPage(1); }}><option value="ALL">All obligation types</option><option value="PENALTY">Rule violation penalty</option><option value="ACCIDENT">Accident-related cost</option><option value="DONATION">Donation</option><option value="EVENT">Event</option><option value="OTHER">Other</option></Select></Field> : <Field id="edir-finance-status" label="Payment status"><Select id="edir-finance-status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="ALL">All statuses</option><option value="UNPAID">Unpaid</option><option value="PAID">Paid</option></Select></Field>}</>}</div>
        {view === "obligations" && memberView ? <DataTable caption="My EDIR obligation register">
          <thead><tr><th>EDIR</th><th>Obligation type</th><th>Due date</th><th>Amount (ETB)</th><th>Paid date</th><th>Payment status</th></tr></thead>
          <tbody>{visible.map((item) => renderObligationRow(item))}</tbody>
        </DataTable> : view === "obligations" ? <DataTable caption="EDIR obligation register">
          <thead><tr><th>Obligation type</th><th>Reason</th></tr></thead>
          <tbody>{visibleCategories.map((category) => {
            const expanded = expandedObligationCategory === category.id;
            const matchingCategoryMembers = category.members.filter((item) => {
              const searchText = `${item.memberName} ${item.memberNumber}`.toLowerCase();
              const unpaid = Number(item.outstandingAmount) > 0;
              return (!categoryMemberSearch || searchText.includes(categoryMemberSearch.toLowerCase()))
                && (categoryMemberStatus === "ALL" || (categoryMemberStatus === "UNPAID" ? unpaid : !unpaid));
            });
            const categoryMemberPages = Math.max(1, Math.ceil(matchingCategoryMembers.length / categoryMemberPageSize));
            const visibleCategoryMembers = matchingCategoryMembers.slice((categoryMemberPage - 1) * categoryMemberPageSize, categoryMemberPage * categoryMemberPageSize);
            return <Fragment key={category.id}>
              <tr className="edir-obligation-category-row" role="button" tabIndex={0} aria-expanded={expanded} aria-label={`${typeLabel[category.type] ?? category.type}: ${category.reason || "No reason"}; ${category.members.length} members`} onClick={() => { setExpandedObligationCategory(expanded ? null : category.id); setCategoryMemberSearch(""); setCategoryMemberStatus("ALL"); setCategoryMemberPage(1); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setExpandedObligationCategory(expanded ? null : category.id); setCategoryMemberSearch(""); setCategoryMemberStatus("ALL"); setCategoryMemberPage(1); } }}>
                <td><span className="edir-obligation-category-toggle"><span aria-hidden="true">{expanded ? "−" : "+"}</span><strong>{typeLabel[category.type] ?? category.type}</strong><small>{category.members.length.toLocaleString()} member{category.members.length === 1 ? "" : "s"}</small></span></td>
                <td>{category.reason || "—"}</td>
              </tr>
              {expanded && <tr className="edir-obligation-expanded-row"><td colSpan={2}><div className="edir-obligation-assigned-list">
                <div className="edir-obligation-assigned-tools">
                  <Field id={`edir-category-member-search-${category.id}`} label="Search assigned members"><Input id={`edir-category-member-search-${category.id}`} type="search" value={categoryMemberSearch} onChange={(event) => { setCategoryMemberSearch(event.target.value); setCategoryMemberPage(1); }} placeholder="Search by name or member number" /></Field>
                  <Field id={`edir-category-member-status-${category.id}`} label="Payment status"><Select id={`edir-category-member-status-${category.id}`} value={categoryMemberStatus} onChange={(event) => { setCategoryMemberStatus(event.target.value); setCategoryMemberPage(1); }}><option value="ALL">All statuses</option><option value="UNPAID">Unpaid</option><option value="PAID">Paid</option></Select></Field>
                </div>
                <div className={`edir-obligation-assigned-heading ${!memberView && canRecordContributions ? "has-payment-action" : ""}`}><span>Assigned member</span><span>Amount (ETB)</span><span>Paid date</span><span>Payment status</span>{!memberView && canRecordContributions && <span>Action</span>}</div>
                {visibleCategoryMembers.map((item) => {
                  const unpaid = Number(item.outstandingAmount) > 0;
                  return <div className={`edir-obligation-assigned-member ${!memberView && canRecordContributions ? "has-payment-action" : ""}`} key={item.obligationId} role="button" tabIndex={0} aria-label={`View ${memberView ? item.workspaceName : item.memberName} obligation details`} onClick={() => setSelectedObligation(item)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedObligation(item); } }}>
                    <span className="edir-obligation-member-link">{!memberView && <strong>#{item.memberNumber}</strong>}<span>{memberView ? item.workspaceName : item.memberName}</span></span>
                    <span className="edir-assigned-amount">{formatETB(item.amount)}</span>
                    <span className="edir-assigned-paid-date">{paidDate(item)}</span>
                    <span className="edir-assigned-payment-status"><span className={`edir-finance-status ${unpaid ? "is-open" : "is-paid"}`}>{unpaid ? "Unpaid" : "Paid"}</span></span>
                    {!memberView && canRecordContributions && <span className="edir-assigned-action"><Button type="button" variant="secondary" disabled={Number(item.outstandingAmount) <= 0} onClick={(event) => { event.stopPropagation(); setPaymentObligationId(item.obligationId); setSelectedObligation(null); setDialog("payment"); }} onKeyDown={(event) => event.stopPropagation()}>Record payment</Button></span>}
                  </div>;
                })}
                {matchingCategoryMembers.length === 0 && <p className="ui-muted">No assigned members match these filters.</p>}
                <Pagination currentPage={categoryMemberPage} totalPages={categoryMemberPages} totalItems={matchingCategoryMembers.length} pageSize={categoryMemberPageSize} pageSizeOptions={[10, 25, 50, 100]} onPageChange={setCategoryMemberPage} onPageSizeChange={(size) => { setCategoryMemberPageSize(size); setCategoryMemberPage(1); }} />
              </div></td></tr>}
            </Fragment>;
          })}</tbody>
        </DataTable> : view === "contributions" && !memberView ? <DataTable caption="EDIR contribution period register">
          <thead><tr><th>Contribution category</th><th>Collected date</th></tr></thead>
          <tbody>{visibleContributionCategories.map((category) => {
            const expanded = expandedContributionCategory === category.id;
            const matchingCategoryMembers = category.members.filter((item) => {
              const searchText = `${item.memberName} ${item.memberNumber}`.toLowerCase();
              const unpaid = Number(item.outstandingAmount) > 0;
              return (!categoryMemberSearch || searchText.includes(categoryMemberSearch.toLowerCase()))
                && (categoryMemberStatus === "ALL" || (categoryMemberStatus === "UNPAID" ? unpaid : !unpaid));
            });
            const categoryMemberPages = Math.max(1, Math.ceil(matchingCategoryMembers.length / categoryMemberPageSize));
            const visibleCategoryMembers = matchingCategoryMembers.slice((categoryMemberPage - 1) * categoryMemberPageSize, categoryMemberPage * categoryMemberPageSize);
            const interval = category.interval ? intervalLabel[category.interval] : null;
            return <Fragment key={category.id}>
              <tr className="edir-obligation-category-row" role="button" tabIndex={0} aria-expanded={expanded} aria-label={`${interval ? `${interval} contribution` : "Contribution period"}, ${category.members.length} assigned members`} onClick={() => { setExpandedContributionCategory(expanded ? null : category.id); setCategoryMemberSearch(""); setCategoryMemberStatus("ALL"); setCategoryMemberPage(1); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setExpandedContributionCategory(expanded ? null : category.id); setCategoryMemberSearch(""); setCategoryMemberStatus("ALL"); setCategoryMemberPage(1); } }}>
                <td><span className="edir-obligation-category-toggle"><span aria-hidden="true">{expanded ? "−" : "+"}</span><strong>{interval ? `${interval} contribution` : "Contribution period"}</strong><small>{category.members.length.toLocaleString()} member{category.members.length === 1 ? "" : "s"}</small></span></td>
                <td>{formatDate(category.dueDate)} · {formatETB(category.amount)}</td>
              </tr>
              {expanded && <tr className="edir-obligation-expanded-row"><td colSpan={2}><div className="edir-obligation-assigned-list">
                <div className="edir-obligation-assigned-tools">
                  <Field id={`edir-contribution-member-search-${category.id}`} label="Search assigned members"><Input id={`edir-contribution-member-search-${category.id}`} type="search" value={categoryMemberSearch} onChange={(event) => { setCategoryMemberSearch(event.target.value); setCategoryMemberPage(1); }} placeholder="Search by name or member number" /></Field>
                  <Field id={`edir-contribution-member-status-${category.id}`} label="Payment status"><Select id={`edir-contribution-member-status-${category.id}`} value={categoryMemberStatus} onChange={(event) => { setCategoryMemberStatus(event.target.value); setCategoryMemberPage(1); }}><option value="ALL">All statuses</option><option value="UNPAID">Unpaid</option><option value="PAID">Paid</option></Select></Field>
                </div>
                <div className="edir-obligation-assigned-heading has-payment-action"><span>Assigned member</span><span>Amount (ETB)</span><span>Paid date</span><span>Payment status</span><span>Action</span></div>
                {visibleCategoryMembers.map((item) => {
                  const unpaid = Number(item.outstandingAmount) > 0;
                  return <div className="edir-obligation-assigned-member has-payment-action" key={item.obligationId} role="button" tabIndex={0} aria-label={`View ${item.memberName} contribution details`} onClick={() => setSelectedObligation(item)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedObligation(item); } }}>
                    <span className="edir-obligation-member-link"><strong>#{item.memberNumber}</strong><span>{item.memberName}</span></span><span className="edir-assigned-amount">{formatETB(item.amount)}</span>
                    <span className="edir-assigned-paid-date">{paidDate(item)}</span>
                    <span className="edir-assigned-payment-status"><span className={`edir-finance-status ${unpaid ? "is-open" : "is-paid"}`}>{unpaid ? "Unpaid" : "Paid"}</span></span>
                    <span className="edir-assigned-action"><Button type="button" variant="secondary" disabled={!unpaid} onClick={(event) => { event.stopPropagation(); setPaymentObligationId(item.obligationId); setSelectedObligation(null); setDialog("payment"); }} onKeyDown={(event) => event.stopPropagation()}>Record payment</Button></span>
                  </div>;
                })}
                {matchingCategoryMembers.length === 0 && <p className="ui-muted">No assigned members match these filters.</p>}
                <Pagination currentPage={categoryMemberPage} totalPages={categoryMemberPages} totalItems={matchingCategoryMembers.length} pageSize={categoryMemberPageSize} pageSizeOptions={[10, 25, 50, 100]} onPageChange={setCategoryMemberPage} onPageSizeChange={(size) => { setCategoryMemberPageSize(size); setCategoryMemberPage(1); }} />
              </div></td></tr>}
            </Fragment>;
          })}</tbody>
        </DataTable> : <DataTable caption="EDIR contribution obligations">
          <thead><tr>{!memberView && <th>Member</th>}{memberView && <th>EDIR</th>}<th>Contribution</th><th>Due date</th><th>Amount (ETB)</th><th>Paid date</th><th>Payment status</th></tr></thead>
          <tbody>{visible.map((item) => renderObligationRow(item))}</tbody>
        </DataTable>}
        <Pagination currentPage={page} totalPages={totalPages} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
      </>}
    </SectionCard>
    {selectedObligation && <Dialog title={typeLabel[selectedObligation.type] ?? selectedObligation.type} description={memberView ? `${selectedObligation.workspaceName ?? "EDIR"} · #${selectedObligation.memberNumber}` : `#${selectedObligation.memberNumber} · ${selectedObligation.memberName}`} placement="right" onClose={() => setSelectedObligation(null)}><dl className="ui-config-grid edir-obligation-details"><div><dt>Reason</dt><dd>{selectedObligation.reason || "—"}</dd></div><div><dt>Due date</dt><dd>{formatDate(selectedObligation.dueDate)}</dd></div><div><dt>Amount (ETB)</dt><dd>{formatETB(selectedObligation.amount)}</dd></div><div><dt>Payment status</dt><dd>{Number(selectedObligation.outstandingAmount) > 0 ? "Unpaid" : "Paid"}</dd></div></dl>{selectedObligation.payments.length > 0 && <section className="edir-obligation-detail-payments"><h3>Payment history</h3><ul>{selectedObligation.payments.map((payment, index) => <li key={`${payment.paidAt}-${index}`}>{formatETB(payment.amount)} · {payment.method.replaceAll("_", " ")} · {formatDate(payment.paidAt)}</li>)}</ul></section>}{!memberView && canRecordContributions && Number(selectedObligation.outstandingAmount) > 0 && <div className="ui-dialog-footer"><Button type="button" onClick={() => { setPaymentObligationId(selectedObligation.obligationId); setSelectedObligation(null); setDialog("payment"); }}>Record payment</Button></div>}{memberView && requestableObligations.some((item) => item.obligationId === selectedObligation.obligationId) && <div className="ui-dialog-footer"><Button type="button" onClick={() => { setRequestObligationId(selectedObligation.obligationId); setDialog("member-payment-request"); }}>Submit payment request</Button></div>}</Dialog>}
    <SectionCard title={memberView ? "My payment requests" : "Member payment requests"} description={memberView ? "Requests are shown as pending until your EDIR administrator reviews them." : "Review member-submitted payment claims. Approving a request records the payment against its obligation."}>
      {pagePaymentRequests.length === 0 ? <EmptyState title="No payment requests">{memberView ? "Payment requests you submit will appear here." : "Member payment requests for this page will appear here."}</EmptyState> : <DataTable caption="EDIR member payment requests">
        <thead><tr>{!memberView && <th>Member</th>}<th>Obligation</th><th>Amount (ETB)</th><th>Submitted</th><th>Status</th></tr></thead>
        <tbody>{visiblePaymentRequests.map((request) => <tr key={request.requestId} className="edir-finance-selectable-row" role="button" tabIndex={0} aria-label={`View payment request details for ${typeLabel[request.type] ?? request.type}`} onClick={() => { setSelectedPaymentRequest(request); setDialog("payment-request-detail"); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedPaymentRequest(request); setDialog("payment-request-detail"); } }}>
          {!memberView && <td>{request.memberName}<br /><span className="ui-muted">#{request.memberNumber}</span></td>}
          <td>{typeLabel[request.type] ?? request.type}{request.workspaceName && <><br /><span className="ui-muted">{request.workspaceName}</span></>}</td>
          <td>{formatETB(request.amount)}</td>
          <td>{formatDate(request.submittedAt)}</td>
          <td><span className={`edir-finance-status ${request.status === "APPROVED" ? "is-paid" : request.status === "REJECTED" ? "is-rejected" : "is-open"}`}>{request.status === "PENDING" ? "Pending review" : request.status === "APPROVED" ? "Approved" : "Rejected"}</span></td>
        </tr>)}</tbody>
      </DataTable>}
      {pagePaymentRequests.length > 0 && <Pagination currentPage={currentPaymentRequestPage} totalPages={paymentRequestTotalPages} totalItems={pagePaymentRequests.length} pageSize={paymentRequestPageSize} onPageChange={setPaymentRequestPage} onPageSizeChange={(size) => { setPaymentRequestPageSize(size); setPaymentRequestPage(1); }} />}
    </SectionCard>
    {dialog === "member-payment-request" && <Dialog title="Submit payment request" description="Report a payment you have made. Your EDIR administrator will review it; your balance changes only after approval." busy={busy} onClose={() => !busy && setDialog(null)} size="wide"><form className="edir-finance-form" onSubmit={submitMemberPaymentRequest}>
      {error && <div className="edir-finance-dialog-message"><Notice tone="error">{error}</Notice></div>}
      <input type="hidden" name="obligationId" value={requestObligationId} />
      <div className="edir-member-request-obligation"><span>Outstanding obligation</span>{requestObligation ? <><strong>{typeLabel[requestObligation.type] ?? requestObligation.type}</strong><span>{requestObligation.workspaceName ?? "EDIR"} · Due {formatDate(requestObligation.dueDate)}</span><span>Outstanding balance: {formatETB(requestObligation.outstandingAmount)}</span></> : <span>This obligation is no longer available for a payment request. Close and refresh the page.</span>}</div>
      <Field id="edir-member-payment-amount" label="Amount paid (ETB)" required><Input id="edir-member-payment-amount" name="amount" required inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,4})?" /></Field>
      <Field id="edir-member-payment-method" label="Payment method" required><Select id="edir-member-payment-method" name="paymentMethod" value={requestPaymentMethod} onChange={(event) => setRequestPaymentMethod(event.target.value)}>{paymentMethodOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
      <Field id="edir-member-payment-paid-at" label="Date paid" required><Input id="edir-member-payment-paid-at" name="paidAt" type="datetime-local" required defaultValue={`${localToday()}T12:00`} /></Field>
      {/* Cash is handed over in person, so it carries neither a transaction id nor proof. */}
      {isTransfer(requestPaymentMethod) && <>
        <Field id="edir-member-payment-reference" label="Transaction ID"><Input id="edir-member-payment-reference" name="externalReference" required maxLength={200} /></Field>
        <EvidenceUpload id="edir-member-payment-evidence" tenantId={tenantId} hint={evidenceHint(requestPaymentMethod)} required value={requestEvidenceFileId} disabled={busy} onChange={setRequestEvidenceFileId} />
      </>}
      <Field id="edir-member-payment-note" label="Note" optional><Input id="edir-member-payment-note" name="memberNote" maxLength={1000} placeholder="Add details for the administrator" /></Field>
      <div className="edir-finance-dialog-actions"><Button type="submit" disabled={busy || !requestObligation}>{busy ? "Submitting…" : "Send payment request"}</Button></div>
    </form></Dialog>}
    {dialog === "payment-request-detail" && selectedPaymentRequest && <Dialog title="Payment request details" description={`${typeLabel[selectedPaymentRequest.type] ?? selectedPaymentRequest.type} · ${formatETB(selectedPaymentRequest.amount)}`} placement="right" onClose={() => { setDialog(null); setSelectedPaymentRequest(null); }}><dl className="ui-config-grid edir-obligation-details">{!memberView && <div><dt>Member</dt><dd>{selectedPaymentRequest.memberName} · #{selectedPaymentRequest.memberNumber}</dd></div>}<div><dt>EDIR</dt><dd>{selectedPaymentRequest.workspaceName ?? "—"}</dd></div><div><dt>Payment status</dt><dd>{selectedPaymentRequest.status === "PENDING" ? "Pending review" : selectedPaymentRequest.status === "APPROVED" ? "Approved" : "Rejected"}</dd></div><div><dt>Amount (ETB)</dt><dd>{formatETB(selectedPaymentRequest.amount)}</dd></div><div><dt>Payment method</dt><dd>{paymentMethodLabel(selectedPaymentRequest.paymentMethod)}</dd></div><div><dt>Date paid</dt><dd>{formatDate(selectedPaymentRequest.paidAt)}</dd></div><div><dt>Submitted</dt><dd>{formatDate(selectedPaymentRequest.submittedAt)}</dd></div><div><dt>Payment reference</dt><dd>{selectedPaymentRequest.externalReference || "—"}</dd></div><div><dt>Note</dt><dd>{selectedPaymentRequest.memberNote || "—"}</dd></div><div><dt>Administrator review note</dt><dd>{selectedPaymentRequest.reviewNote || "—"}</dd></div></dl>{!memberView && selectedPaymentRequest.status === "PENDING" && <div className="ui-dialog-footer"><Button type="button" onClick={() => { setPaymentRequestNote(""); setDialog("review-payment-request"); }}>Review payment request</Button></div>}</Dialog>}
    {dialog === "review-payment-request" && selectedPaymentRequest && <Dialog title="Review payment request" description={`${selectedPaymentRequest.memberName} · ${typeLabel[selectedPaymentRequest.type] ?? selectedPaymentRequest.type} · ${formatETB(selectedPaymentRequest.amount)}`} busy={busy} onClose={() => !busy && setDialog(null)} size="wide"><div className="edir-finance-review">{error && <div className="edir-finance-dialog-message"><Notice tone="error">{error}</Notice></div>}<p><strong>Amount (ETB):</strong> {formatETB(selectedPaymentRequest.amount)}</p><p><strong>Payment method:</strong> {paymentMethodLabel(selectedPaymentRequest.paymentMethod)}</p><p><strong>Date paid:</strong> {formatDate(selectedPaymentRequest.paidAt)}</p>{selectedPaymentRequest.externalReference && <p><strong>Reference:</strong> {selectedPaymentRequest.externalReference}</p>}{selectedPaymentRequest.memberNote && <p><strong>Member note:</strong> {selectedPaymentRequest.memberNote}</p>}<Field id="edir-payment-request-review-note" label="Review note" optional><Input id="edir-payment-request-review-note" value={paymentRequestNote} maxLength={1000} onChange={(event) => setPaymentRequestNote(event.target.value)} placeholder="Add a note for the member" /></Field><div className="edir-finance-dialog-actions"><Button type="button" variant="secondary" disabled={busy} onClick={() => void reviewMemberPaymentRequest("REJECTED")}>Reject</Button><Button type="button" disabled={busy} onClick={() => void reviewMemberPaymentRequest("APPROVED")}>{busy ? "Saving…" : "Approve and record payment"}</Button></div></div></Dialog>}
    {dialog === "obligation" && <Dialog title="Add one-time obligation" description="All active members are selected initially. Unselect members who should not receive this charge." busy={busy} onClose={() => !busy && setDialog(null)} size="wide"><form className="edir-finance-form" onSubmit={createObligation}>
      <fieldset className="edir-obligation-member-list"><legend>Members ({selectedMemberships.length.toLocaleString()} of {data.members.length.toLocaleString()} selected)</legend>
        <div className="edir-obligation-member-tools">
          <div className="edir-obligation-member-filters"><Field id="edir-obligation-member-search" label="Search members"><Input id="edir-obligation-member-search" type="search" value={memberSearch} onChange={(event) => { setMemberSearch(event.target.value); setMemberPage(1); }} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} autoComplete="off" placeholder="Search by name or member number" /></Field></div>
          <p className="edir-obligation-search-count" aria-live="polite">Showing {matchingMembers.length.toLocaleString()} matching active member{matchingMembers.length === 1 ? "" : "s"}.</p>
          <div className="edir-obligation-member-actions"><Button type="button" variant="secondary" onClick={() => setSelectedMemberships(data.members.map((member) => member.membershipId))}>Select all members</Button><Button type="button" variant="secondary" disabled={!matchingMembers.length} onClick={() => setSelectedMemberships((current) => [...new Set([...current, ...matchingMembers.map((member) => member.membershipId)])])}>Select matching</Button><Button type="button" variant="secondary" onClick={() => setSelectedMemberships([])}>Clear selection</Button></div>
        </div>
        {matchingMembers.length === 0 ? <p className="ui-muted">No members match this search.</p> : <div className="edir-obligation-member-options">{visibleMembers.map((member) => <label key={member.membershipId}><input type="checkbox" checked={selectedMembershipSet.has(member.membershipId)} onChange={(event) => setSelectedMemberships((current) => event.target.checked ? [...current, member.membershipId] : current.filter((id) => id !== member.membershipId))} /> <span>{member.memberName} <small>#{member.memberNumber}</small></span></label>)}</div>}
        <div className="edir-obligation-member-footer"><Pagination currentPage={memberPage} totalPages={memberPages} totalItems={matchingMembers.length} pageSize={memberPageSize} pageSizeOptions={[5]} onPageChange={setMemberPage} onPageSizeChange={() => {}} /></div>
      </fieldset>
      <Field id="edir-obligation-type" label="Obligation type" required><Select id="edir-obligation-type" name="type" defaultValue="PENALTY"><option value="PENALTY">Rule violation penalty</option><option value="ACCIDENT">Accident-related cost</option><option value="DONATION">Donation</option><option value="EVENT">Event</option><option value="OTHER">Other</option></Select></Field>
      <Field id="edir-obligation-reason" label="Reason" required><Input id="edir-obligation-reason" name="reason" required minLength={3} maxLength={1000} placeholder="Describe why this obligation was recorded" /></Field>
      <Field id="edir-obligation-amount" label="Amount (ETB)" required><Input id="edir-obligation-amount" name="amount" required inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,4})?" /></Field>
      <input type="hidden" name="currency" value="ETB" />
      <Field id="edir-obligation-date" label="Due date" required><Input id="edir-obligation-date" name="dueDate" type="date" required defaultValue={localToday()} /></Field>
      {selectedMemberships.length === 0 && <p className="ui-muted">Select at least one member to record this obligation.</p>}
      <div className="edir-finance-dialog-actions"><Button type="submit" disabled={busy || selectedMemberships.length === 0}>{busy ? "Saving…" : "Record obligation"}</Button></div>
    </form></Dialog>}
    {dialog === "payment" && <Dialog title="Record contribution payment" description="Record money received and apply it to one outstanding obligation." busy={busy} onClose={() => !busy && setDialog(null)} size="wide"><form className="edir-finance-form" onSubmit={recordPayment}>
      <input type="hidden" name="obligationId" value={paymentObligationId} />
      <div className="edir-member-request-obligation"><span>Outstanding obligation</span>{paymentObligation ? <><strong>{paymentObligation.memberName} · #{paymentObligation.memberNumber}</strong><span>{typeLabel[paymentObligation.type] ?? paymentObligation.type} · Due {formatDate(paymentObligation.dueDate)}</span><span>Outstanding balance: {formatETB(paymentObligation.outstandingAmount)}</span></> : <span>This obligation is no longer available. Close and refresh the page.</span>}</div>
      <Field id="edir-payment-amount" label="Amount received (ETB)" required><Input id="edir-payment-amount" name="amount" required inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,4})?" /></Field>
      <Field id="edir-payment-method" label="Payment method" required><Select id="edir-payment-method" name="paymentMethod" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>{paymentMethodOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
      <Field id="edir-payment-date" label="Received at" required><Input id="edir-payment-date" name="paidAt" type="datetime-local" required defaultValue={`${localToday()}T12:00`} /></Field>
      {isTransfer(paymentMethod) && <>
        <Field id="edir-payment-reference" label="Transaction ID"><Input id="edir-payment-reference" name="externalReference" required maxLength={200} /></Field>
        <EvidenceUpload id="edir-payment-evidence" tenantId={tenantId} hint={evidenceHint(paymentMethod)} value={evidenceFileId} disabled={busy} onChange={setEvidenceFileId} />
      </>}
      <div className="edir-finance-dialog-actions"><Button type="submit" disabled={busy || !paymentObligation}>{busy ? "Saving…" : "Record payment"}</Button></div>
    </form></Dialog>}
  </div>;
}
