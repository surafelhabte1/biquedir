"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { EqubCycle, EqubParticipation, EqubParticipantPage, EqubContributionHistoryItem } from "../../../../../packages/contracts/src/equb/index";
import type { PersonCandidate } from "../../../../../packages/contracts/src/platform/person";
import { Button, SectionCard, StatusBadge, DataTable, Notice, EmptyState, LoadingState, Field, Input, DirectoryTable, DirectoryToolbar } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formErrors } from "../../components/ui/forms";
import { PersonPicker, personName } from "../person/person-picker";
import { equbRequest } from "./request";

export function CycleParticipants({ tenantId, workspaceId, cycle, actions, refresh }: {
  tenantId: string; workspaceId: string; cycle: EqubCycle; actions: string[]; refresh: () => Promise<void>;
}) {
  const path = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}`;
  const persons = `/api/platform/tenants/${encodeURIComponent(tenantId)}/persons`;
  const [roster, setRoster] = useState<EqubParticipantPage>();
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [payoutFilter, setPayoutFilter] = useState("ALL");
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<PersonCandidate>();
  const [activePosition, setActivePosition] = useState<EqubParticipation>();
  const [dialogMode, setDialogMode] = useState<"details" | "history" | "position" | "deactivate">();
  const [contributionHistory, setContributionHistory] = useState<EqubContributionHistoryItem[]>();
  const [modal, setModal] = useState(false);
  const [pending, setPending] = useState(false), [error, setError] = useState(""), [dialogError, setDialogError] = useState(""), [success, setSuccess] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lock = useRef(false);
  async function run(work: () => Promise<void>, inDialog = false) {
    if (lock.current) return;
    lock.current = true; setPending(true); inDialog ? setDialogError("") : setError("");
    try { await work(); } catch (e) { const message = e instanceof Error ? e.message : "We couldn't complete this action."; inDialog ? setDialogError(message) : setError(message); }
    finally { lock.current = false; setPending(false); }
  }
  async function load() {
    const query = new URLSearchParams({ page: String(pageNumber), pageSize: String(pageSize), search: appliedSearch, status: statusFilter, payoutStatus: payoutFilter });
    const page = await equbRequest<EqubParticipantPage>(`${path}/participants?${query}`);
    setRoster(page);
  }
  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => { void run(() => load()); }, [path, cycle.lifecycleStatus, pageNumber, pageSize, appliedSearch, statusFilter, payoutFilter]);
  async function personRequest<T>(url: string, body: unknown): Promise<T> {
    if (lock.current) throw new Error("An action is already pending.");
    lock.current = true; setPending(true); setDialogError("");
    try { return await equbRequest<T>(url, body); }
    catch (e) { setDialogError(e instanceof Error ? e.message : "We couldn't load this person."); throw e; }
    finally { lock.current = false; setPending(false); }
  }
  function close() { setModal(false); setSelected(undefined); setErrors({}); setDialogError(""); }
  function closePositionDialog() { setDialogMode(undefined); setActivePosition(undefined); setContributionHistory(undefined); setDialogError(""); setErrors({}); }
  async function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    if (!selected) return;
    const data = new FormData(form);
    await run(async () => { await equbRequest(`${path}/participants`, { personId: selected.personId, participationNo: Number(data.get("participationNo")) }); close(); setSuccess("Participant enrolled in this cycle."); await load(); }, true);
  }
  async function changePosition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length || !activePosition) return;
    const data = new FormData(form);
    await run(async () => {
      await equbRequest(`${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/position`, { participationNo: Number(data.get("participationNo")) }, "PUT");
      closePositionDialog(); setSuccess("Participation position updated."); await load();
    }, true);
  }
  async function showHistory(position: EqubParticipation) {
    setActivePosition(position); setDialogMode("history"); setContributionHistory(undefined);
    await run(async () => {
      const values = await equbRequest<EqubContributionHistoryItem[]>(`${path}/participants/${encodeURIComponent(position.cycleParticipationId)}/contributions`);
      setContributionHistory(values);
    }, true);
  }
  async function deactivate() {
    if (!activePosition) return;
    await run(async () => {
      await equbRequest(`${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}`, undefined, "DELETE");
      closePositionDialog(); setSuccess("Participant position deactivated."); await load();
    }, true);
  }
  const canEnroll = cycle.lifecycleStatus === "READY" && actions.includes("EQUB_PARTICIPATION_CREATE") && (actions.includes("PERSON_READ") || actions.includes("PERSON_CREATE"));
  function amount(value?: string, currency = cycle.snapshot.rules.currency) {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(value ?? 0));
  }
  return <div aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(() => load())}>Try again</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    <SectionCard title="Cycle roster" description="Each row is a participation position in this cycle." actions={canEnroll && <Button disabled={pending} onClick={() => { setDialogError(""); setModal(true); }}>Add participant</Button>}>
      {!roster ? !error && <LoadingState label="Loading participant positions..." /> : null}
      {roster && <>
        <DirectoryToolbar search={search} onSearchChange={value => { setSearch(value); setPageNumber(1); }} searchPlaceholder="Search participants, phone, or position" filters={[
          { id: "position-status", label: "Position status", value: statusFilter, onChange: value => { setStatusFilter(value); setPageNumber(1); }, options: [{ value: "ACTIVE", label: "Active" }, { value: "WITHDRAWN", label: "Withdrawn" }] },
          { id: "payout-status", label: "Payout status", value: payoutFilter, onChange: value => { setPayoutFilter(value); setPageNumber(1); }, options: [{ value: "NOT_SCHEDULED", label: "Not scheduled" }, { value: "ORDER_ASSIGNED", label: "Order assigned" }, { value: "AUTHORIZED", label: "Authorized" }, { value: "PARTIALLY_PAID", label: "Partially paid" }, { value: "PAID", label: "Paid" }] },
        ]} onClearFilters={() => { setSearch(""); setStatusFilter("ALL"); setPayoutFilter("ALL"); setPageNumber(1); }} idPrefix="equb-participants" />
        {roster.items.length > 0 ? <DirectoryTable caption="Cycle participant positions" pagination={{ currentPage: pageNumber, totalPages: Math.max(1, Math.ceil(roster.totalItems / pageSize)), totalItems: roster.totalItems, pageSize, onPageChange: setPageNumber, onPageSizeChange: size => { setPageSize(size); setPageNumber(1); } }}>
          <thead><tr><th scope="col">Position ID</th><th scope="col">Participant</th><th scope="col">Phone</th><th scope="col">Assigned position</th><th scope="col">Expected contributions</th><th scope="col">Recorded contributions</th><th scope="col">Outstanding</th><th scope="col">Payout status</th><th scope="col">Position status</th><th scope="col">Actions</th></tr></thead><tbody>{roster.items.map(row => <tr key={row.cycleParticipationId}>
            <td><code title={row.cycleParticipationId}>{row.cycleParticipationId.slice(0, 8)}</code></td><td>{row.personName ?? (actions.includes("PERSON_READ") ? "Name unavailable" : "Restricted")}</td><td>{row.phone ?? (actions.includes("PERSON_READ") ? "Not provided" : "Restricted")}</td><td>{row.participationNo}</td>
            <td>{amount(row.expectedContributions, row.currency)}</td><td>{amount(row.recordedContributions, row.currency)}</td><td>{amount(row.outstandingAmount, row.currency)}</td>
            <td><StatusBadge status={row.payoutStatus ?? "NOT_SCHEDULED"} /></td><td><StatusBadge status={row.currentStatus} /></td>
            <td><div className="ui-actions"><Button type="button" variant="ghost" onClick={() => { setActivePosition(row); setDialogMode("details"); }}>Details</Button><Button type="button" variant="ghost" onClick={() => void showHistory(row)}>Contribution history</Button>{canEnroll && row.currentStatus === "ACTIVE" && <><Button type="button" variant="ghost" onClick={() => { setActivePosition(row); setDialogMode("position"); }}>Change position</Button><Button type="button" variant="ghost" onClick={() => { setActivePosition(row); setDialogMode("deactivate"); }}>Deactivate</Button></>}</div></td>
          </tr>)}</tbody>
        </DirectoryTable> : <EmptyState title={roster.totalItems ? "No positions on this page" : (search || statusFilter !== "ALL" || payoutFilter !== "ALL" ? "No matching participants" : "No participants yet")} action={(search || statusFilter !== "ALL" || payoutFilter !== "ALL") && <Button variant="secondary" onClick={() => { setSearch(""); setStatusFilter("ALL"); setPayoutFilter("ALL"); setPageNumber(1); }}>Clear filters</Button>}>{roster.totalItems ? "Choose another page." : cycle.lifecycleStatus === "READY" ? "Add a member and assign one or more positions in this cycle." : "No positions have been enrolled in this cycle."}</EmptyState>}
      </>}
      {cycle.lifecycleStatus === "ACTIVE" && <Notice>This cycle is active. Ordinary participant setup is closed.</Notice>}
    </SectionCard>
    {modal && <Dialog title={selected ? "Enroll participant" : "Add participant"} description={cycle.name} busy={pending} onClose={close}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      {!selected ? <PersonPicker tenantId={tenantId} canRead={actions.includes("PERSON_READ")} canCreate={actions.includes("PERSON_CREATE")} busy={pending} request={personRequest} onSelected={person => { setSelected(person); setDialogError(""); }} /> : <form noValidate data-participation-enroll onSubmit={enroll}>
        <div className="ui-selected-person"><div><p className="ui-eyebrow">Selected person</p><strong>{personName(selected)}</strong></div><Button variant="ghost" disabled={pending} onClick={() => { setSelected(undefined); setErrors({}); setDialogError(""); }}>Change</Button></div>
        <Field id="participation-number" label="Participation position number" hint="Enter a unique position number for this cycle. Position numbers are assigned explicitly within EQUB." error={errors["participation-number"]}><Input name="participationNo" type="number" required min={1} max={100000} disabled={pending} autoFocus /></Field>
        <div className="ui-dialog-footer"><Button disabled={pending}>{pending ? "Enrolling..." : "Enroll participant"}</Button></div>
      </form>}
    </Dialog>}
    {dialogMode === "details" && activePosition && <Dialog title={activePosition.personName ?? "Participant details"} description={activePosition.phone ?? "No phone number recorded"} onClose={closePositionDialog}>
      <dl className="ui-config-grid"><div><dt>Position ID</dt><dd><code>{activePosition.cycleParticipationId}</code></dd></div><div><dt>Member ID</dt><dd><code>{activePosition.personId}</code></dd></div><div><dt>Assigned position</dt><dd>{activePosition.participationNo}</dd></div><div><dt>Position status</dt><dd><StatusBadge status={activePosition.currentStatus} /></dd></div><div><dt>Expected contributions</dt><dd>{amount(activePosition.expectedContributions, activePosition.currency)}</dd></div><div><dt>Recorded contributions</dt><dd>{amount(activePosition.recordedContributions, activePosition.currency)}</dd></div><div><dt>Outstanding</dt><dd>{amount(activePosition.outstandingAmount, activePosition.currency)}</dd></div><div><dt>Payout status</dt><dd><StatusBadge status={activePosition.payoutStatus ?? "NOT_SCHEDULED"} /></dd></div></dl>
    </Dialog>}
    {dialogMode === "history" && activePosition && <Dialog title="Contribution history" description={`${activePosition.personName ?? "Participant"} · Position ${activePosition.participationNo}`} busy={pending} onClose={closePositionDialog}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      {!contributionHistory ? !dialogError && <LoadingState label="Loading contribution history..." /> : contributionHistory.length ? <DataTable caption="Contribution obligations and payments"><thead><tr><th scope="col">Due</th><th scope="col">Expected</th><th scope="col">Recorded</th><th scope="col">Outstanding</th><th scope="col">Status</th><th scope="col">Payments</th></tr></thead><tbody>{contributionHistory.map(item => <tr key={item.obligationId}><td>{item.dueDate ?? (item.dueSessionNo ? `Session ${item.dueSessionNo}` : "Not scheduled")}</td><td>{amount(item.expectedAmount, item.currency)}</td><td>{amount(item.recordedAmount, item.currency)}</td><td>{amount(item.outstandingAmount, item.currency)}</td><td><StatusBadge status={item.status} /></td><td>{item.payments.length ? item.payments.map((payment, index) => <div key={`${payment.paidAt}-${index}`}>{amount(payment.amount, item.currency)} · {payment.method} · {payment.status}</div>) : "No payments recorded"}</td></tr>)}</tbody></DataTable> : <EmptyState title="No contribution history">No contribution schedules have been recorded for this position.</EmptyState>}
    </Dialog>}
    {dialogMode === "position" && activePosition && <Dialog title="Update assigned position" description={activePosition.personName ?? "Participant"} busy={pending} onClose={closePositionDialog}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <form noValidate onSubmit={changePosition}><Field id="updated-position-number" label="Assigned position" hint="Position numbers must be unique within this cycle." error={errors["updated-position-number"]}><Input name="participationNo" type="number" required min={1} max={100000} defaultValue={activePosition.participationNo} disabled={pending} autoFocus /></Field><div className="ui-dialog-footer"><Button disabled={pending}>{pending ? "Saving..." : "Save position"}</Button></div></form>
    </Dialog>}
    {dialogMode === "deactivate" && activePosition && <Dialog title="Deactivate this position?" description={`${activePosition.personName ?? "Participant"} · Position ${activePosition.participationNo}`} busy={pending} onClose={closePositionDialog}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <p>The position will be retained in the cycle history and marked withdrawn. This is only allowed before activation and when it has no financial records.</p><div className="ui-dialog-footer"><Button variant="secondary" disabled={pending} onClick={closePositionDialog}>Cancel</Button><Button disabled={pending} onClick={() => void deactivate()}>{pending ? "Deactivating..." : "Deactivate position"}</Button></div>
    </Dialog>}
  </div>;
}
